-- Paper Ladder schema: profiles, papers, terms, comments, uploads bucket.
-- Reads are public; writes to papers/terms happen only through the server
-- (service role) after Claude has processed a source.

create type public.reader_level as enum ('age5', 'age15', 'age25', 'swe', 'ml', 'original');
create type public.source_kind as enum ('arxiv', 'pdf', 'photo');

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  level public.reader_level not null default 'age25',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are public" on public.profiles
  for select using (true);
create policy "users update their own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- A profile row is created for every new auth user from sign-up metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta_level text := new.raw_user_meta_data ->> 'level';
  meta_name text := nullif(trim(new.raw_user_meta_data ->> 'display_name'), '');
begin
  insert into public.profiles (id, display_name, level)
  values (
    new.id,
    left(coalesce(meta_name, split_part(coalesce(new.email, 'reader'), '@', 1)), 40),
    case when meta_level in ('age5', 'age15', 'age25', 'swe', 'ml', 'original')
      then meta_level::public.reader_level else 'age25' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------------ papers
create table public.papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  authors text[] not null default '{}',
  venue text,
  source public.source_kind not null,
  source_url text,            -- arXiv abs URL, when known
  arxiv_id text unique,       -- de-duplicates arXiv submissions
  storage_path text,          -- uploads bucket path for PDFs and photos
  hook text not null,         -- the single most interesting finding (feed card)
  versions jsonb not null,    -- { age5, age15, age25, swe, ml, original }
  model text,                 -- Claude model that wrote the versions
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index papers_created_at_idx on public.papers (created_at desc);
create index papers_created_by_idx on public.papers (created_by, created_at desc);

alter table public.papers enable row level security;
create policy "papers are public" on public.papers for select using (true);

-- ------------------------------------------------------------------- terms
create table public.terms (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers (id) on delete cascade,
  term text not null,
  aliases text[] not null default '{}',
  definitions jsonb not null, -- { age5, age15, age25, swe, ml, original }
  example text not null
);

create index terms_paper_idx on public.terms (paper_id);

alter table public.terms enable row level security;
create policy "terms are public" on public.terms for select using (true);

-- ---------------------------------------------------------------- comments
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  level public.reader_level not null default 'age25', -- commenter's level when posted
  body text not null check (char_length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index comments_paper_idx on public.comments (paper_id, created_at);

alter table public.comments enable row level security;
create policy "comments are public" on public.comments for select using (true);
create policy "signed-in users comment as themselves" on public.comments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "users delete their own comments" on public.comments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- The level tag always comes from the commenter's profile, never the client,
-- and replies stay one level deep on the same paper.
create function public.prepare_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  parent public.comments%rowtype;
begin
  select level into new.level from public.profiles where id = new.user_id;
  if not found then
    raise exception 'profile missing for commenter';
  end if;
  if new.parent_id is not null then
    select * into parent from public.comments where id = new.parent_id;
    if parent.paper_id is distinct from new.paper_id then
      raise exception 'reply must be on the same paper';
    end if;
    new.parent_id := coalesce(parent.parent_id, parent.id);
  end if;
  return new;
end $$;

create trigger comments_prepare before insert on public.comments
  for each row execute function public.prepare_comment();

-- -------------------------------------------------------------------- feed
create view public.feed with (security_invoker = true) as
  select
    p.id, p.title, p.authors, p.venue, p.source, p.hook, p.created_at,
    (select count(*) from public.comments c where c.paper_id = p.id)::int as comment_count
  from public.papers p;

-- Trigger functions are not part of the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.prepare_comment() from public, anon, authenticated;

-- ----------------------------------------------------------------- storage
-- Private bucket: users upload into their own folder; the server reads with
-- the service role to send the file to Claude.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'uploads', 'uploads', false, 20971520,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "users upload into their own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

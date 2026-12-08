# Paper Ladder

ML research explained at your level. Add a paper (PDF, arXiv link, or a photo of a poster or slide) and Claude rewrites it at six levels, highlights every technical term, and opens the floor for questions tagged by the asker's level.

Stack: Next.js 16 (App Router), Supabase (auth, Postgres, storage), Claude API (`claude-opus-5-5`, PDF and vision input). Mobile-first.

## Status

**Not deployed yet and not seeded yet.** Both need accounts and keys that the build session did not have: a Supabase project, a Claude API key, a Vercel account, and network access to arXiv. Everything below "Set up" is what remains; it is about 15 minutes of work.

### Done

- **Add a paper** (`/add`): take a photo, paste an arXiv link or ID, or upload a PDF (up to 20 MB). Photos are shrunk on the phone before upload. Progress is streamed while Claude works.
- **Six levels**: age 5, age 15, age 25, software engineer, some ML, original. One Claude call reads the source and returns all five rewrites, the most interesting finding, and the terms (`src/lib/claude.ts`). "Original" is the abstract (from arXiv when available) or Claude's transcription of the poster.
- **Tappable terms**: every listed term and its aliases and plurals are highlighted in the text. Tapping one opens a sheet with the definition on the same six-level ladder and a short example.
- **Comments** on each paper, tagged with the commenter's level, with one level of replies and a filter by level. The tag is set by the database from the commenter's profile.
- **Feed** (`/`): one full-screen card per paper showing its most interesting finding; swipe up for the next, tap to open the paper and its comments.
- **Accounts**: email and password, with a display name and a level.
- **Safety rails**: papers and terms can only be written by the server; row level security covers every table and the upload bucket; adding papers requires sign-in and is capped at 10 per account per day (`PAPER_DAILY_LIMIT`); arXiv papers are de-duplicated.
- **Seeding** (`npm run seed`): runs 20 NeurIPS 2026 papers through the same pipeline. See "Seed" below.

### How it was tested

- Type-check, lint and production build pass.
- The database migration was applied to a local Postgres and the access rules were exercised in SQL: anonymous users can read but not write; users can comment only as themselves, delete only their own comments, edit only their own profile, upload only into their own folder; nobody but the server can add papers.
- Every screen and flow was driven in a phone-sized browser (feed swipe, level switching, term sheet, sign-in, comment, reply, filter, profile, add-paper progress and errors, dark mode) against a stand-in API serving fixture data.
- **Not tested**: anything against a real Supabase project or the real Claude API. The first real sign-up, upload, and paper are the first true end-to-end run. Expect to tune the prompt in `src/lib/claude.ts` after seeing real output.

## Set up

1. **Supabase**: create a project. Run `supabase/migrations/20261208000000_init.sql` in the SQL editor (or `npx supabase link` then `npx supabase db push`). For a conference demo, turn off "Confirm email" under Authentication → Sign In / Providers → Email, otherwise new users must click an email link before they can sign in.
2. **Environment**: copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key, service role key, and `ANTHROPIC_API_KEY`.
3. **Run**: `npm install`, then `npm run dev`.
4. **Seed**: `npm run seed`.
5. **Deploy**: import the repo in Vercel, add the same four environment variables, deploy. The ingest route asks for a 300-second limit, which Vercel's default (Fluid compute) allows.

## Seed

`seed/neurips2026.json` lists 28 arXiv papers whose authors say they were accepted to NeurIPS 2026. They were found by web search; the official NeurIPS site was not reachable from the build session. So the seed script checks each one against arXiv before using it (the title must match and the author note must say NeurIPS 2026, not a workshop or a submission) and takes the first 20 that pass. It prints what it skipped and why. It can be re-run safely.

Cost: each paper sends the full PDF to Claude, roughly $0.30 to $0.60 per paper at current Opus 5.5 prices, so about $10 for the seed.

## What's next

- Deploy and seed (above), then read ten real outputs and tune the prompt.
- Sign in with a magic link or Google; password sign-up is the slowest step at a poster.
- Moderation: report and remove for comments and papers. Today anyone signed in can add to the public feed.
- Feed ranking (most discussed, newest, by topic) and paging past 60 papers. Comment counts on feed cards refresh on reload, not live.
- "Explain this bit": select a passage and ask Claude at your level.
- Share cards for a paper's finding, and per-paper link previews.
- Notify people when their question gets an answer.

## Layout

```
src/app/                 pages: feed, paper/[id], add, me; api/ingest
src/components/          Feed, PaperReader, TermSheet, Comments, AddPaper, Account
src/lib/claude.ts        the prompt, output schema and Claude call
src/lib/ingest.ts        source → Claude → database
src/lib/arxiv.ts         arXiv metadata and PDF fetch
src/lib/highlight.ts     term matching
supabase/migrations/     schema, access rules, storage bucket
scripts/seed.mts         NeurIPS 2026 seeding
```

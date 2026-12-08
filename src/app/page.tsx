import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Feed } from "@/components/Feed";
import { supabasePublic } from "@/lib/supabase/server";
import type { FeedCard } from "@/lib/types";

async function FeedLoader() {
  await connection(); // always render the feed fresh, at request time
  const { data, error } = await supabasePublic()
    .from("feed")
    .select("id, title, authors, venue, source, hook, created_at, comment_count")
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) {
    console.error("feed query failed", error);
    return <FeedMessage title="The feed didn't load" body="Check your connection and reload." />;
  }
  if (!data || data.length === 0) {
    return (
      <FeedMessage title="No papers yet" body="Be the first: add a PDF, an arXiv link or a photo of a poster.">
        <Link href="/add" className="mt-5 inline-flex h-12 items-center rounded-xl bg-accent px-5 font-semibold text-accent-ink">
          Add a paper
        </Link>
      </FeedMessage>
    );
  }
  return <Feed cards={data as FeedCard[]} />;
}

function FeedMessage({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-8 text-center">
      <h1 className="font-serif text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted">{body}</p>
      {children}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="feed" aria-busy="true" aria-label="Loading papers">
      <div className="flex flex-col justify-center gap-4 px-6">
        <div className="h-4 w-28 animate-pulse rounded bg-line" />
        <div className="h-8 w-full animate-pulse rounded bg-line" />
        <div className="h-8 w-11/12 animate-pulse rounded bg-line" />
        <div className="h-8 w-2/3 animate-pulse rounded bg-line" />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<FeedSkeleton />}>
      <FeedLoader />
    </Suspense>
  );
}

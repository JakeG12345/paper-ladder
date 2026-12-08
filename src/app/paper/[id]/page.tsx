import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Comments } from "@/components/Comments";
import { PaperReader } from "@/components/PaperReader";
import { supabasePublic } from "@/lib/supabase/server";
import type { Paper, Term } from "@/lib/types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PaperLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const db = supabasePublic();
  const [paper, terms] = await Promise.all([
    db
      .from("papers")
      .select("id, title, authors, venue, source, source_url, hook, versions, created_at")
      .eq("id", id)
      .maybeSingle(),
    db.from("terms").select("id, term, aliases, definitions, example").eq("paper_id", id),
  ]);
  if (paper.error) throw paper.error;
  if (terms.error) throw terms.error;
  if (!paper.data) notFound();

  return (
    <>
      <PaperReader paper={paper.data as Paper} terms={terms.data as Term[]} />
      <Comments paperId={id} />
    </>
  );
}

function PaperSkeleton() {
  return (
    <div className="space-y-4 px-5 pt-8" aria-busy="true" aria-label="Loading paper">
      <div className="h-7 w-5/6 animate-pulse rounded bg-line" />
      <div className="h-4 w-1/2 animate-pulse rounded bg-line" />
      <div className="h-11 w-full animate-pulse rounded-lg bg-line" />
      <div className="h-40 w-full animate-pulse rounded bg-line" />
    </div>
  );
}

export default function PaperPage({ params }: PageProps<"/paper/[id]">) {
  return (
    <Suspense fallback={<PaperSkeleton />}>
      <PaperLoader params={params} />
    </Suspense>
  );
}

import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ClaudeDeclinedError } from "@/lib/claude";
import { ingest, IngestError } from "@/lib/ingest";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { IngestEvent } from "@/lib/types";

// Reading a full paper and writing six levels can take a couple of minutes.
export const maxDuration = 300;

const DAILY_LIMIT = Number(process.env.PAPER_DAILY_LIMIT ?? 10);

const Body = z.union([
  z.object({ kind: z.literal("arxiv"), input: z.string().min(1).max(300) }),
  z.object({ kind: z.enum(["pdf", "photo"]), path: z.string().min(1).max(300) }),
]);

function publicMessage(error: unknown): string {
  if (error instanceof IngestError) return error.message;
  if (error instanceof ClaudeDeclinedError) return "Claude declined to process that source.";
  if (error instanceof Anthropic.RateLimitError) return "Claude is busy right now. Try again in a minute.";
  if (error instanceof Anthropic.BadRequestError)
    return "Claude couldn't read that file. It may be too large, password-protected or damaged.";
  if (error instanceof Anthropic.APIError) return "Claude had a problem processing that. Try again.";
  return "Something went wrong while processing that. Try again.";
}

// POST /api/ingest: the signed-in user submits a source; progress is streamed
// back as newline-delimited JSON (see IngestEvent).
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return Response.json({ error: "Sign in to add a paper." }, { status: 401 });

  const db = supabaseAdmin();
  const { data: auth } = await db.auth.getUser(token);
  const user = auth?.user;
  if (!user) return Response.json({ error: "Sign in to add a paper." }, { status: 401 });

  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  // Each paper costs real money to process, so cap what one account can add.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await db
    .from("papers")
    .select("id", { count: "exact", head: true })
    .eq("created_by", user.id)
    .gte("created_at", since);
  if (countError) return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  if ((count ?? 0) >= DAILY_LIMIT) {
    return Response.json({ error: `You've added ${DAILY_LIMIT} papers today. Come back tomorrow.` }, { status: 429 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let lastWrite = 0;
      const emit = (event: IngestEvent) => {
        // Writing progress arrives per token; a few updates a second is plenty.
        if ("stage" in event && event.stage === "writing") {
          const now = Date.now();
          if (now - lastWrite < 400) return;
          lastWrite = now;
        }
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        const result = await ingest(body.data, user.id, emit);
        emit({ done: true, ...result });
      } catch (error) {
        if (!(error instanceof IngestError)) console.error("ingest failed", error);
        emit({ error: publicMessage(error) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}

import "server-only";
import { fetchArxivPaper, fetchArxivPdf, parseArxivId } from "./arxiv";
import { CLAUDE_MODEL, writeLadder, type PaperLadder, type SourceBlock } from "./claude";
import { supabaseAdmin } from "./supabase/server";
import type { IngestEvent, SourceKind } from "./types";

export type IngestRequest =
  | { kind: "arxiv"; input: string }
  | { kind: "pdf" | "photo"; path: string };

// An error whose message is safe and useful to show to the person uploading.
export class IngestError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

type Emit = (event: IngestEvent) => void;

function sniff(bytes: Buffer): "application/pdf" | "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  return null;
}

// Turns one source into a saved paper: fetch it, have Claude write the ladder,
// store the paper and its terms. Returns the paper id.
export async function ingest(
  request: IngestRequest,
  userId: string | null,
  emit: Emit,
  overrides: { venue?: string } = {},
): Promise<{ id: string; existing: boolean }> {
  const db = supabaseAdmin();
  emit({ stage: "fetching" });

  let source: SourceBlock;
  let hint: string | null = null;
  let known: { title: string; authors: string[]; original: string } | null = null;
  const row: { source: SourceKind; source_url: string | null; arxiv_id: string | null; storage_path: string | null } = {
    source: request.kind,
    source_url: null,
    arxiv_id: null,
    storage_path: null,
  };

  if (request.kind === "arxiv") {
    const id = parseArxivId(request.input);
    if (!id) throw new IngestError("That doesn't look like an arXiv link. Try something like arxiv.org/abs/1706.03762.");

    const { data: existing, error } = await db.from("papers").select("id").eq("arxiv_id", id).maybeSingle();
    if (error) throw error;
    if (existing) return { id: existing.id, existing: true };

    const [meta, pdf] = await Promise.all([fetchArxivPaper(id), fetchArxivPdf(id)]);
    source = { kind: "pdf", base64: pdf.toString("base64") };
    hint = `arXiv metadata. Title: ${meta.title}. Authors: ${meta.authors.join(", ")}.${
      meta.comment ? ` Author note: ${meta.comment}` : ""
    }`;
    known = { title: meta.title, authors: meta.authors, original: meta.abstract };
    row.source_url = meta.url;
    row.arxiv_id = id;
  } else {
    // Uploads live under the uploader's own folder; never read anyone else's.
    if (!userId || !request.path.startsWith(`${userId}/`) || request.path.includes("..")) {
      throw new IngestError("Upload not found.", 404);
    }
    const { data: file, error } = await db.storage.from("uploads").download(request.path);
    if (error || !file) throw new IngestError("Upload not found.", 404);
    const bytes = Buffer.from(await file.arrayBuffer());
    const type = sniff(bytes);
    if (request.kind === "pdf") {
      if (type !== "application/pdf") throw new IngestError("That file isn't a PDF.");
      source = { kind: "pdf", base64: bytes.toString("base64") };
    } else {
      if (!type || type === "application/pdf") throw new IngestError("That file isn't a JPEG, PNG or WebP image.");
      source = { kind: "image", base64: bytes.toString("base64"), mediaType: type };
    }
    row.storage_path = request.path;
  }

  emit({ stage: "reading" });
  const ladder = await writeLadder(source, hint, (chars) => emit({ stage: "writing", chars }));
  if (!ladder.is_research) {
    throw new IngestError("Claude couldn't find readable research in that. Try a clearer photo or a different file.", 422);
  }

  emit({ stage: "saving" });
  const { data: paper, error: insertError } = await db
    .from("papers")
    .insert({
      ...row,
      title: known?.title ?? ladder.title,
      authors: known?.authors ?? ladder.authors,
      venue: overrides.venue ?? ladder.venue,
      hook: ladder.hook,
      versions: { ...ladder.versions, original: known?.original ?? ladder.original },
      model: CLAUDE_MODEL,
      created_by: userId,
    })
    .select("id")
    .single();
  if (insertError) {
    // Two people submitted the same arXiv paper at once: use the first one.
    if (insertError.code === "23505" && row.arxiv_id) {
      const { data: winner } = await db.from("papers").select("id").eq("arxiv_id", row.arxiv_id).single();
      if (winner) return { id: winner.id, existing: true };
    }
    throw insertError;
  }

  const terms = uniqueTerms(ladder.terms).map((term) => ({ paper_id: paper.id, ...term }));
  if (terms.length > 0) {
    const { error: termsError } = await db.from("terms").insert(terms);
    if (termsError) {
      await db.from("papers").delete().eq("id", paper.id);
      throw termsError;
    }
  }
  return { id: paper.id, existing: false };
}

function uniqueTerms(terms: PaperLadder["terms"]) {
  const seen = new Set<string>();
  return terms.filter((t) => {
    const key = t.term.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

import type { LevelId, LevelText } from "./levels";

export type SourceKind = "arxiv" | "pdf" | "photo";

export type FeedCard = {
  id: string;
  title: string;
  authors: string[];
  venue: string | null;
  source: SourceKind;
  hook: string;
  created_at: string;
  comment_count: number;
};

export type Paper = {
  id: string;
  title: string;
  authors: string[];
  venue: string | null;
  source: SourceKind;
  source_url: string | null;
  hook: string;
  versions: LevelText;
  created_at: string;
};

export type Term = {
  id: string;
  term: string;
  aliases: string[];
  definitions: LevelText;
  example: string;
};

export type Profile = { id: string; display_name: string; level: LevelId };

export type Comment = {
  id: string;
  paper_id: string;
  user_id: string;
  parent_id: string | null;
  level: LevelId;
  body: string;
  created_at: string;
  author: { display_name: string } | null;
};

// Progress lines streamed by POST /api/ingest (newline-delimited JSON).
export type IngestEvent =
  | { stage: "fetching" | "reading" | "saving" }
  | { stage: "writing"; chars: number }
  | { done: true; id: string; existing: boolean }
  | { error: string };

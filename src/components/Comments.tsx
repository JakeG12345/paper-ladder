"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LEVELS, type LevelId } from "@/lib/levels";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Comment } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { LevelBadge } from "./LevelLadder";

function timeAgo(iso: string) {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

// Returns null when the request fails.
async function fetchComments(paperId: string): Promise<Comment[] | null> {
  const { data, error } = await supabaseBrowser()
    .from("comments")
    .select("id, paper_id, user_id, parent_id, level, body, created_at, author:profiles(display_name)")
    .eq("paper_id", paperId)
    .order("created_at", { ascending: true });
  return error ? null : (data as unknown as Comment[]);
}

export function Comments({ paperId }: { paperId: string }) {
  const { ready, session, profile } = useAuth();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<LevelId | "all">("all");
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await fetchComments(paperId);
    setLoadError(result === null);
    if (result) setComments(result);
  }, [paperId]);

  useEffect(() => {
    let cancelled = false;
    fetchComments(paperId).then((result) => {
      if (cancelled) return;
      setLoadError(result === null);
      if (result) setComments(result);
    });
    return () => {
      cancelled = true;
    };
  }, [paperId]);

  const threads = useMemo(() => {
    const all = comments ?? [];
    const replies = new Map<string, Comment[]>();
    for (const c of all) {
      if (c.parent_id) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c]);
    }
    return all
      .filter((c) => !c.parent_id)
      .filter((c) => filter === "all" || c.level === filter || (replies.get(c.id) ?? []).some((r) => r.level === filter))
      .reverse() // newest threads first, replies oldest first
      .map((c) => ({ root: c, replies: replies.get(c.id) ?? [] }));
  }, [comments, filter]);

  const levelsPresent = useMemo(() => {
    const present = new Set((comments ?? []).map((c) => c.level));
    return LEVELS.filter((l) => present.has(l.id));
  }, [comments]);

  async function remove(id: string) {
    const { error } = await supabaseBrowser().from("comments").delete().eq("id", id);
    if (!error) setComments((prev) => prev?.filter((c) => c.id !== id && c.parent_id !== id) ?? null);
  }

  const total = comments?.length ?? 0;
  return (
    <section aria-labelledby="comments-title" className="border-t border-line px-5 pb-10 pt-6">
      <h2 id="comments-title" className="font-serif text-xl font-semibold">
        Discussion{total > 0 && <span className="ml-2 text-base font-normal text-muted">{total}</span>}
      </h2>
      <p className="mt-1 text-sm text-muted">Every comment shows the writer&apos;s level, so beginners can ask and experts can answer.</p>

      <div className="mt-4">
        {!ready ? null : session && profile ? (
          <Composer paperId={paperId} parentId={null} onPosted={load} />
        ) : (
          <Link
            href={`/me?next=/paper/${paperId}`}
            className="flex h-12 items-center justify-center rounded-xl border border-line bg-card font-semibold text-accent"
          >
            Sign in to ask or answer
          </Link>
        )}
      </div>

      {levelsPresent.length > 1 && (
        <div className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Filter comments by level">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")} label="Everyone" />
          {levelsPresent.map((l) => (
            <FilterChip key={l.id} active={filter === l.id} onClick={() => setFilter(l.id)} label={l.person} color={l.color} />
          ))}
        </div>
      )}

      {loadError && (
        <p className="mt-5 text-sm text-danger" role="alert">
          Comments didn&apos;t load.{" "}
          <button type="button" onClick={load} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}
      {comments && total === 0 && <p className="mt-5 text-muted">No comments yet. Ask the first question.</p>}

      <ul className="mt-5 space-y-5">
        {threads.map(({ root, replies }) => (
          <li key={root.id}>
            <CommentItem comment={root} mine={root.user_id === session?.user.id} onDelete={remove} />
            {replies.length > 0 && (
              <ul className="ml-4 mt-3 space-y-3 border-l-2 border-line pl-4">
                {replies.map((reply) => (
                  <li key={reply.id}>
                    <CommentItem comment={reply} mine={reply.user_id === session?.user.id} onDelete={remove} />
                  </li>
                ))}
              </ul>
            )}
            {session && profile && (
              <div className="ml-4 mt-1 pl-4">
                {replyTo === root.id ? (
                  <Composer
                    paperId={paperId}
                    parentId={root.id}
                    onPosted={() => {
                      setReplyTo(null);
                      load();
                    }}
                    onCancel={() => setReplyTo(null)}
                  />
                ) : (
                  <button type="button" onClick={() => setReplyTo(root.id)} className="-ml-2 h-11 px-2 text-sm font-semibold text-accent">
                    Reply
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FilterChip({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      style={active && color ? { background: color, borderColor: color } : undefined}
      className={`h-9 shrink-0 rounded-full border px-3 text-sm font-medium ${
        active ? (color ? "text-white" : "border-ink bg-ink text-paper") : "border-line bg-card text-muted"
      }`}
    >
      {label}
    </button>
  );
}

function CommentItem({ comment, mine, onDelete }: { comment: Comment; mine: boolean; onDelete: (id: string) => void }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold">{comment.author?.display_name ?? "Someone"}</span>
        <LevelBadge level={comment.level} />
        <span className="text-xs text-muted">{timeAgo(comment.created_at)}</span>
        {mine && (
          <button type="button" onClick={() => onDelete(comment.id)} className="ml-auto text-xs font-medium text-muted underline">
            Delete
          </button>
        )}
      </div>
      <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">{comment.body}</p>
    </div>
  );
}

function Composer({
  paperId,
  parentId,
  onPosted,
  onCancel,
}: {
  paperId: string;
  parentId: string | null;
  onPosted: () => void;
  onCancel?: () => void;
}) {
  const { profile } = useAuth();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().from("comments").insert({ paper_id: paperId, parent_id: parentId, body: text });
    setBusy(false);
    if (error) {
      setError("Your comment wasn't posted. Try again.");
      return;
    }
    setBody("");
    onPosted();
  }

  const label = parentId ? "Your reply" : "Your question or comment";
  return (
    <form onSubmit={submit} className="rounded-xl border border-line bg-card p-3">
      <label className="sr-only" htmlFor={`comment-${parentId ?? "new"}`}>
        {label}
      </label>
      <textarea
        id={`comment-${parentId ?? "new"}`}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={2000}
        rows={parentId ? 2 : 3}
        placeholder={parentId ? "Write a reply" : "Ask anything. No question is too basic."}
        className="w-full resize-none bg-transparent text-base leading-relaxed outline-none placeholder:text-muted"
      />
      {error && (
        <p className="mb-2 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
          <span className="truncate">Posting as {profile.display_name}</span>
          <LevelBadge level={profile.level} />
        </span>
        <span className="flex shrink-0 gap-2">
          {onCancel && (
            <button type="button" onClick={onCancel} className="h-11 rounded-lg px-3 text-sm font-semibold text-muted">
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={busy || !body.trim()}
            className="h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink disabled:opacity-40"
          >
            {busy ? "Posting…" : parentId ? "Reply" : "Post"}
          </button>
        </span>
      </div>
    </form>
  );
}

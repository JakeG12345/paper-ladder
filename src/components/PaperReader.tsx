"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { buildMatcher, segment } from "@/lib/highlight";
import { levelInfo } from "@/lib/levels";
import type { Paper, Term } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { LevelLadder } from "./LevelLadder";
import { TermSheet } from "./TermSheet";

export function PaperReader({ paper, terms }: { paper: Paper; terms: Term[] }) {
  const { level, setLevel } = useAuth();
  const [openTerm, setOpenTerm] = useState<Term | null>(null);

  const matcher = useMemo(() => buildMatcher(terms), [terms]);
  const termsById = useMemo(() => new Map(terms.map((t) => [t.id, t])), [terms]);
  const paragraphs = useMemo(
    () =>
      (paper.versions[level] ?? "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => segment(p, matcher)),
    [paper.versions, level, matcher],
  );
  const info = levelInfo(level);

  return (
    <article>
      <header className="px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link href="/" className="-ml-2 inline-flex h-11 items-center px-2 text-sm font-medium text-muted">
          ← Feed
        </Link>
        {paper.venue && <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-accent">{paper.venue}</p>}
        <h1 className="mt-1 font-serif text-2xl font-semibold leading-tight text-balance">{paper.title}</h1>
        {paper.authors.length > 0 && <p className="mt-2 text-sm text-muted">{paper.authors.join(", ")}</p>}
      </header>

      <div className="sticky top-0 z-20 mt-4 border-b border-line bg-paper/95 px-5 pb-3 pt-3 backdrop-blur">
        <LevelLadder value={level} onChange={setLevel} label="Reading level" />
        <p className="mt-2 text-xs text-muted" aria-live="polite">
          Reading as: <span className="font-semibold" style={{ color: info.color }}>{info.label}</span>
          {level === "original" ? " (the authors' own words)" : " (written by Claude)"}
        </p>
      </div>

      <div className="space-y-4 px-5 py-5 text-[1.0625rem] leading-relaxed">
        {paragraphs.map((segments, i) => (
          <p key={`${level}-${i}`}>
            {segments.map((seg, j) => {
              const term = seg.termId ? termsById.get(seg.termId) : undefined;
              return term ? (
                <button key={j} type="button" className="term" onClick={() => setOpenTerm(term)}>
                  {seg.text}
                </button>
              ) : (
                <span key={j}>{seg.text}</span>
              );
            })}
          </p>
        ))}
        <p className="text-sm text-muted">
          {terms.length > 0 && "Tap a highlighted term for a definition. "}
          {paper.source_url && (
            <a href={paper.source_url} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">
              Read the full paper on arXiv
            </a>
          )}
        </p>
      </div>

      {openTerm && <TermSheet key={openTerm.id} term={openTerm} startLevel={level} onClose={() => setOpenTerm(null)} />}
    </article>
  );
}

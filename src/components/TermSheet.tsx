"use client";

import { useEffect, useRef, useState } from "react";
import { levelInfo, type LevelId } from "@/lib/levels";
import type { Term } from "@/lib/types";
import { LevelLadder } from "./LevelLadder";

// Bottom sheet with a term's definition at any level, plus an example.
export function TermSheet({ term, startLevel, onClose }: { term: Term; startLevel: LevelId; onClose: () => void }) {
  const [level, setLevel] = useState<LevelId>(startLevel);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const info = levelInfo(level);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
      aria-labelledby="term-title"
      className="scrim m-0 h-full max-h-none w-full max-w-none bg-black/40 p-0 backdrop:bg-transparent"
    >
      <div className="sheet absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-xl overflow-y-auto rounded-t-2xl bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 text-ink shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <h2 id="term-title" className="font-serif text-xl font-semibold leading-tight">
            {term.term}
          </h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close definition"
            className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-2xl text-muted"
          >
            ×
          </button>
        </div>

        <div className="mt-3">
          <LevelLadder value={level} onChange={setLevel} label="Definition level" />
        </div>
        <p className="mt-1.5 text-xs font-semibold" style={{ color: info.color }}>
          {info.label}
        </p>

        <p className="mt-3 text-[1.0625rem] leading-relaxed" aria-live="polite">
          {term.definitions[level]}
        </p>

        <div className="mt-4 rounded-xl border border-line bg-paper p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Example</p>
          <p className="mt-1 leading-relaxed">{term.example}</p>
        </div>
      </div>
    </dialog>
  );
}

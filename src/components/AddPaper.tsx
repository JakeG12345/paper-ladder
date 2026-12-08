"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { IngestEvent } from "@/lib/types";
import { useAuth } from "./AuthProvider";

type Tab = "arxiv" | "pdf" | "photo";
type Progress = { step: 0 | 1 | 2 | 3; chars: number };

const TABS: { id: Tab; label: string }[] = [
  { id: "photo", label: "Photo" },
  { id: "arxiv", label: "arXiv link" },
  { id: "pdf", label: "PDF" },
];
const STEPS = ["Getting the source", "Claude is reading it", "Writing it at six levels", "Saving"];
const MAX_UPLOAD = 20 * 1024 * 1024;
const TYPICAL_CHARS = 16000; // rough size of a finished entry, for the progress bar

// Phone photos are far larger than Claude needs; shrink before uploading so
// it works on conference wifi.
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not read that image."))), "image/jpeg", 0.85),
  );
}

export function AddPaper() {
  const router = useRouter();
  const { ready, session } = useAuth();
  const [tab, setTab] = useState<Tab>("photo");
  const [link, setLink] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  async function upload(kind: "pdf" | "photo", file: File) {
    const blob = kind === "photo" ? await shrinkPhoto(file) : file;
    if (blob.size > MAX_UPLOAD) throw new Error("That file is larger than 20 MB.");
    const path = `${session!.user.id}/${crypto.randomUUID()}.${kind === "pdf" ? "pdf" : "jpg"}`;
    const { error } = await supabaseBrowser()
      .storage.from("uploads")
      .upload(path, blob, { contentType: kind === "pdf" ? "application/pdf" : "image/jpeg" });
    if (error) throw new Error("The upload didn't go through. Check your connection and try again.");
    return path;
  }

  async function run(job: { kind: "arxiv"; input: string } | { kind: "pdf" | "photo"; file: File }) {
    setError(null);
    setProgress({ step: 0, chars: 0 });
    try {
      const body = job.kind === "arxiv" ? job : { kind: job.kind, path: await upload(job.kind, job.file) };
      // Use a fresh token: the session in state may be about to expire.
      const { data } = await supabaseBrowser().auth.getSession();
      const response = await fetch("/api/ingest", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify(body),
      });
      if (!response.ok || !response.body) {
        const failure = await response.json().catch(() => null);
        throw new Error(failure?.error ?? "Something went wrong. Try again.");
      }

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line) as IngestEvent;
          if ("error" in event) throw new Error(event.error);
          if ("done" in event) {
            finished = true;
            router.push(`/paper/${event.id}`);
          } else if (event.stage === "reading") setProgress({ step: 1, chars: 0 });
          else if (event.stage === "writing") setProgress({ step: 2, chars: event.chars });
          else if (event.stage === "saving") setProgress({ step: 3, chars: 0 });
        }
      }
      if (!finished) throw new Error("The connection dropped before the paper was ready. Try again.");
    } catch (caught) {
      setProgress(null);
      setError(caught instanceof Error ? caught.message : "Something went wrong. Try again.");
    }
  }

  function pick(kind: "pdf" | "photo") {
    return (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = ""; // allow picking the same file again after an error
      if (file) run({ kind, file });
    };
  }

  if (progress) return <Working progress={progress} />;

  const big = "flex h-14 w-full items-center justify-center rounded-xl font-semibold";
  return (
    <div className="px-5 pt-[max(2rem,env(safe-area-inset-top))]">
      <h1 className="font-serif text-3xl font-semibold">Add a paper</h1>
      <p className="mt-1 text-muted">Claude rewrites it at six levels and highlights every technical term.</p>

      {ready && !session ? (
        <Link href="/me?next=/add" className={`${big} mt-6 bg-accent text-accent-ink`}>
          Sign in to add a paper
        </Link>
      ) : (
        <>
          <div role="tablist" aria-label="Source type" className="mt-6 flex rounded-xl border border-line bg-card p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls="source-panel"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`h-11 flex-1 rounded-lg text-sm font-semibold ${tab === t.id ? "bg-ink text-paper" : "text-muted"}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div id="source-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-5">
            {tab === "photo" && (
              <div className="space-y-3">
                <p className="text-sm text-muted">Snap a poster or a slide. Get the whole thing in frame and hold steady.</p>
                <input ref={cameraInput} type="file" accept="image/*" capture="environment" onChange={pick("photo")} className="hidden" />
                <input ref={libraryInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={pick("photo")} className="hidden" />
                <button type="button" disabled={!session} onClick={() => cameraInput.current?.click()} className={`${big} bg-accent text-accent-ink disabled:opacity-40`}>
                  Take a photo
                </button>
                <button type="button" disabled={!session} onClick={() => libraryInput.current?.click()} className={`${big} border border-line bg-card disabled:opacity-40`}>
                  Choose from library
                </button>
              </div>
            )}

            {tab === "arxiv" && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (link.trim()) run({ kind: "arxiv", input: link.trim() });
                }}
                className="space-y-3"
              >
                <label htmlFor="arxiv-link" className="text-sm font-semibold">
                  arXiv link or ID
                </label>
                <input
                  id="arxiv-link"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  placeholder="arxiv.org/abs/1706.03762"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="h-12 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus:border-accent placeholder:text-muted"
                />
                <button type="submit" disabled={!session || !link.trim()} className={`${big} bg-accent text-accent-ink disabled:opacity-40`}>
                  Explain this paper
                </button>
              </form>
            )}

            {tab === "pdf" && (
              <div className="space-y-3">
                <p className="text-sm text-muted">Upload the paper as a PDF, up to 20 MB.</p>
                <input ref={pdfInput} type="file" accept="application/pdf" onChange={pick("pdf")} className="hidden" />
                <button type="button" disabled={!session} onClick={() => pdfInput.current?.click()} className={`${big} bg-accent text-accent-ink disabled:opacity-40`}>
                  Choose a PDF
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {error && (
        <p className="mt-4 rounded-xl border border-danger/40 p-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <p className="mt-6 text-xs text-muted">Papers you add appear in the public feed.</p>
    </div>
  );
}

function Working({ progress }: { progress: Progress }) {
  const writing = Math.min(0.97, progress.chars / TYPICAL_CHARS);
  return (
    <div className="px-5 pt-[max(2rem,env(safe-area-inset-top))]" role="status" aria-live="polite">
      <h1 className="font-serif text-3xl font-semibold">Working on it</h1>
      <p className="mt-1 text-muted">This usually takes a minute or two. Keep this page open.</p>
      <ol className="mt-8 space-y-5">
        {STEPS.map((label, index) => {
          const state = index < progress.step ? "done" : index === progress.step ? "now" : "todo";
          return (
            <li key={label} className={`flex items-start gap-3 ${state === "todo" ? "text-muted" : ""}`}>
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  state === "done"
                    ? "bg-accent text-accent-ink"
                    : state === "now"
                      ? "animate-pulse border-2 border-accent text-accent"
                      : "border-2 border-line"
                }`}
              >
                {state === "done" ? "✓" : index + 1}
              </span>
              <div className="flex-1">
                <p className={state === "now" ? "font-semibold" : ""}>
                  {label}
                  {state === "done" && <span className="sr-only"> (done)</span>}
                </p>
                {index === 2 && state === "now" && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${writing * 100}%` }} />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

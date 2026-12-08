"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DEFAULT_LEVEL, LEVELS, type LevelId } from "@/lib/levels";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { useAuth } from "./AuthProvider";

const input =
  "h-12 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus:border-accent placeholder:text-muted";
const primary = "h-12 w-full rounded-xl bg-accent font-semibold text-accent-ink disabled:opacity-40";

// Where to go after signing in; only same-site paths are honoured.
function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export function Account() {
  const { ready, session, profile } = useAuth();
  if (!ready) return <div className="px-5 pt-10 text-muted">Loading…</div>;
  if (!session) return <SignIn />;
  if (!profile) return <div className="px-5 pt-10 text-muted">Loading your profile…</div>;
  return <ProfileEditor />;
}

function LevelPicker({ value, onChange }: { value: LevelId; onChange: (level: LevelId) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Your level</legend>
      <p className="mt-0.5 text-sm text-muted">Shown next to your comments so people know how to answer you.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {LEVELS.map((level) => {
          const active = value === level.id;
          return (
            <label
              key={level.id}
              style={active ? { borderColor: level.color, color: level.color } : undefined}
              className={`flex h-12 cursor-pointer items-center justify-center rounded-xl border-2 px-2 text-center text-sm font-semibold ${
                active ? "bg-card" : "border-line bg-card text-muted"
              }`}
            >
              <input
                type="radio"
                name="level"
                value={level.id}
                checked={active}
                onChange={() => onChange(level.id)}
                className="sr-only"
              />
              {level.person}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [level, setLevel] = useState<LevelId>(DEFAULT_LEVEL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const auth = supabaseBrowser().auth;
    const result =
      mode === "in"
        ? await auth.signInWithPassword({ email, password })
        : await auth.signUp({
            email,
            password,
            options: { data: { display_name: name.trim(), level }, emailRedirectTo: window.location.origin },
          });
    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (!result.data.session) {
      setNotice("Check your email for a link to confirm your account, then sign in.");
      setMode("in");
      return;
    }
    const next = nextPath();
    if (next) router.replace(next);
  }

  return (
    <div className="px-5 pt-[max(2rem,env(safe-area-inset-top))]">
      <h1 className="font-serif text-3xl font-semibold">Paper Ladder</h1>
      <p className="mt-1 text-muted">
        {mode === "in" ? "Sign in to comment and add papers." : "Create an account to comment and add papers."}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === "up" && (
          <div>
            <label htmlFor="name" className="text-sm font-semibold">
              Display name
            </label>
            <input id="name" required maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-1`} />
          </div>
        )}
        <div>
          <label htmlFor="email" className="text-sm font-semibold">
            Email
          </label>
          <input id="email" type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${input} mt-1`} />
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-semibold">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={`${input} mt-1`}
          />
          {mode === "up" && <p className="mt-1 text-xs text-muted">At least 8 characters.</p>}
        </div>
        {mode === "up" && <LevelPicker value={level} onChange={setLevel} />}

        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="text-sm" role="status">
            {notice}
          </p>
        )}
        <button type="submit" disabled={busy} className={primary}>
          {busy ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => {
          setMode(mode === "in" ? "up" : "in");
          setError(null);
        }}
        className="mt-3 h-12 w-full text-sm font-semibold text-accent"
      >
        {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </div>
  );
}

function ProfileEditor() {
  const router = useRouter();
  const { session, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile!.display_name);
  const [level, setLevel] = useState<LevelId>(profile!.level);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Arriving here from "Sign in to …" on another page: go back once signed in.
  useEffect(() => {
    const next = nextPath();
    if (next) router.replace(next);
  }, [router]);

  const dirty = name.trim() !== profile!.display_name || level !== profile!.level;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    const { error } = await supabaseBrowser()
      .from("profiles")
      .update({ display_name: name.trim(), level })
      .eq("id", session!.user.id);
    setBusy(false);
    if (error) {
      setStatus({ ok: false, text: "Your changes weren't saved. Try again." });
      return;
    }
    await refreshProfile();
    setStatus({ ok: true, text: "Saved." });
  }

  return (
    <div className="px-5 pt-[max(2rem,env(safe-area-inset-top))]">
      <h1 className="font-serif text-3xl font-semibold">You</h1>
      <p className="mt-1 truncate text-muted">{session!.user.email}</p>

      <form onSubmit={save} className="mt-6 space-y-5">
        <div>
          <label htmlFor="display-name" className="text-sm font-semibold">
            Display name
          </label>
          <input id="display-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} className={`${input} mt-1`} />
        </div>
        <LevelPicker value={level} onChange={setLevel} />
        {status && (
          <p className={`text-sm ${status.ok ? "" : "text-danger"}`} role={status.ok ? "status" : "alert"}>
            {status.text}
          </p>
        )}
        <button type="submit" disabled={busy || !dirty || !name.trim()} className={primary}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </form>

      <button type="button" onClick={() => supabaseBrowser().auth.signOut()} className="mt-3 h-12 w-full text-sm font-semibold text-muted">
        Sign out
      </button>
    </div>
  );
}

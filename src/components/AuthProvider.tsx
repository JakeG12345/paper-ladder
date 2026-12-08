"use client";

import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { DEFAULT_LEVEL, isLevel, type LevelId } from "@/lib/levels";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Profile } from "@/lib/types";

type AuthState = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  // The reading level used across the app; remembered on this device.
  level: LevelId;
  setLevel: (level: LevelId) => void;
};

const AuthContext = createContext<AuthState | null>(null);

// The chosen reading level lives in localStorage so it survives reloads.
const LEVEL_KEY = "paper-ladder-level";
const levelListeners = new Set<() => void>();
const levelStore = {
  subscribe(listener: () => void) {
    levelListeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      levelListeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
  get: () => localStorage.getItem(LEVEL_KEY),
  getOnServer: () => null,
  set(level: LevelId) {
    localStorage.setItem(LEVEL_KEY, level);
    levelListeners.forEach((listener) => listener());
  },
};

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data } = await supabaseBrowser()
    .from("profiles")
    .select("id, display_name, level")
    .eq("id", userId)
    .maybeSingle();
  return data as Profile | null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [loadedProfile, setLoadedProfile] = useState<Profile | null>(null);
  const storedLevel = useSyncExternalStore(levelStore.subscribe, levelStore.get, levelStore.getOnServer);
  const userId = session?.user.id;

  useEffect(() => {
    const supabase = supabaseBrowser();
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    fetchProfile(userId).then((profile) => {
      if (!cancelled) setLoadedProfile(profile);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refreshProfile = useCallback(async () => {
    if (userId) setLoadedProfile(await fetchProfile(userId));
  }, [userId]);

  // Ignore a profile left over from a previous account on this device.
  const profile = userId && loadedProfile?.id === userId ? loadedProfile : null;
  // Until they pick a level here, read at the level on their profile.
  const level = isLevel(storedLevel) ? storedLevel : (profile?.level ?? DEFAULT_LEVEL);

  const value = useMemo(
    () => ({ ready, session, profile, refreshProfile, level, setLevel: levelStore.set }),
    [ready, session, profile, refreshProfile, level],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

let client: SupabaseClient | undefined;

// One browser client; the session lives in localStorage.
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    const { url, anonKey } = supabaseEnv();
    client = createClient(url, anonKey);
  }
  return client;
}

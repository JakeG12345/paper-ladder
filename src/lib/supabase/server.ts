import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseEnv } from "./env";

const serverOptions = { auth: { persistSession: false, autoRefreshToken: false } };

// Anonymous client for public reads during server rendering.
export function supabasePublic() {
  const { url, anonKey } = supabaseEnv();
  return createClient(url, anonKey, serverOptions);
}

// Service-role client: bypasses row level security. Server only.
export function supabaseAdmin() {
  const { url } = supabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set.");
  return createClient(url, key, serverOptions);
}

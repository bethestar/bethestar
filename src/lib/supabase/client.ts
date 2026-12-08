import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL, supabaseReady } from "./config";

/** 브라우저용 Supabase 클라이언트. 설정 전이면 null */
export function createClient() {
  if (!supabaseReady) return null;
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
}

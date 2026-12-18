import { createClient } from "@supabase/supabase-js";

// Server-only Supabase client using the SERVICE ROLE key — this bypasses Row
// Level Security entirely and can perform Auth Admin actions (create/ban/
// delete users, reset passwords). It must NEVER be imported from a "use
// client" component or any code path that ships to the browser; it only
// belongs inside app/api route handlers, which run in the Next.js server
// runtime where env vars stay server-side.
//
// The key itself is intentionally NOT hardcoded here (unlike the publishable
// key in lib/supabase.ts) — it's a secret and must be set as the
// SUPABASE_SERVICE_ROLE_KEY environment variable in Vercel (Production +
// Preview) and in .env.local for local dev. Find it in the Supabase
// dashboard under Project Settings → API → service_role key.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://wlkqrptrvxpbdufkvxyl.supabase.co";

export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. Add it in Vercel → Project Settings → Environment Variables."
    );
  }
  return createClient(SUPABASE_URL, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

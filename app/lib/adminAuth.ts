import type { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Same publishable/anon key the client app uses — safe to reference here,
// it's not a secret. RLS on public.profiles is what actually gates access.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://wlkqrptrvxpbdufkvxyl.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_luU5GCUxfbB98dQ1cHdv7g_kGL9JgJj";

export class AdminAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/**
 * Verifies the request's `Authorization: Bearer <token>` header belongs to a
 * signed-in admin. Throws AdminAuthError(401) if the token is missing,
 * invalid, or expired; AdminAuthError(403) if the token is valid but the
 * user's profile role isn't "admin". Returns the authenticated user on
 * success.
 *
 * The token is verified against Supabase Auth via getUser() (not just
 * decoded locally) so a revoked or expired session can't be replayed. The
 * role check itself runs through the normal RLS-gated `profiles` query
 * (profiles_select_own policy) rather than the service-role client, so this
 * function never needs elevated privileges just to check "is this caller an
 * admin?".
 */
export async function requireAdmin(req: NextRequest) {
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new AdminAuthError("Missing Authorization header", 401);
  }

  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData, error: userErr } = await client.auth.getUser(token);
  if (userErr || !userData.user) {
    throw new AdminAuthError("Invalid or expired session", 401);
  }

  const { data: profile, error: profileErr } = await client
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .single();
  if (profileErr || !profile || profile.role !== "admin") {
    throw new AdminAuthError("Admin access required", 403);
  }

  return userData.user;
}

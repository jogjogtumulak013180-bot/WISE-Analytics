import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, AdminAuthError } from "../../../../lib/adminAuth";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { deriveTempPassword } from "../../../../lib/tempPassword";
import type { User } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

async function authOrError(
  req: NextRequest
): Promise<{ user: User } | { error: NextResponse }> {
  try {
    const user = await requireAdmin(req);
    return { user };
  } catch (e) {
    const status = e instanceof AdminAuthError ? e.status : 401;
    const message = e instanceof AdminAuthError ? e.message : "Unauthorized";
    return { error: NextResponse.json({ error: message }, { status }) };
  }
}

/**
 * PATCH /api/admin/users/[id]
 * Body: { action: "reset-password" } — re-derives the temp password from
 *   the user's own email (see lib/tempPassword.ts, same as account
 *   creation) and flags must_change_password so they're forced to pick
 *   their own on next login.
 * Body: { action: "ban" | "unban" } — deactivates/reactivates the account.
 */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authOrError(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const action = body?.action;
  const admin = supabaseAdmin();

  if (action === "reset-password") {
    const { data: fetched, error: fetchErr } = await admin.auth.admin.getUserById(params.id);
    if (fetchErr || !fetched.user?.email) {
      return NextResponse.json({ error: fetchErr?.message ?? "User not found" }, { status: 404 });
    }
    const password = deriveTempPassword(fetched.user.email);

    const { error: pwErr } = await admin.auth.admin.updateUserById(params.id, { password });
    if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 400 });

    const { error: profErr } = await admin
      .from("profiles")
      .update({ must_change_password: true })
      .eq("id", params.id);
    if (profErr) return NextResponse.json({ error: profErr.message }, { status: 500 });

    return NextResponse.json({ ok: true, password });
  }

  if (action === "ban" || action === "unban") {
    if (auth.user.id === params.id) {
      return NextResponse.json({ error: "You can't deactivate your own account." }, { status: 400 });
    }
    // GoTrue has no literal "permanent" ban — ~100 years is the standard
    // workaround; "none" clears it.
    const ban_duration = action === "ban" ? "876000h" : "none";
    const { error: banErr } = await admin.auth.admin.updateUserById(params.id, { ban_duration });
    if (banErr) return NextResponse.json({ error: banErr.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

/** DELETE /api/admin/users/[id] — permanently removes the auth user (cascades to profiles). */
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await authOrError(req);
  if ("error" in auth) return auth.error;

  if (auth.user.id === params.id) {
    return NextResponse.json({ error: "You can't delete your own account." }, { status: 400 });
  }

  const admin = supabaseAdmin();
  const { error } = await admin.auth.admin.deleteUser(params.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}

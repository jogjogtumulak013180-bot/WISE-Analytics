import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, AdminAuthError } from "../../../lib/adminAuth";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/users
 * Body: { email, password, role }
 * Creates a new Supabase Auth user (email/password, pre-confirmed) plus the
 * matching profiles row. The account is forced to change its password on
 * first login (must_change_password: true), same as the existing single-user
 * flow in AuthGate.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (e) {
    const status = e instanceof AdminAuthError ? e.status : 401;
    const message = e instanceof AdminAuthError ? e.message : "Unauthorized";
    return NextResponse.json({ error: message }, { status });
  }

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const role = body?.role === "admin" ? "admin" : "contractor";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Temporary password must be at least 8 characters" }, { status: 400 });
  }

  const admin = supabaseAdmin();

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createErr || !created.user) {
    return NextResponse.json({ error: createErr?.message ?? "Failed to create user" }, { status: 400 });
  }

  const { error: profileErr } = await admin.from("profiles").insert({
    id: created.user.id,
    email,
    role,
    must_change_password: true,
  });
  if (profileErr) {
    // Don't leave an orphaned, role-less login behind if the profile insert fails.
    await admin.auth.admin.deleteUser(created.user.id);
    return NextResponse.json({ error: `Profile creation failed: ${profileErr.message}` }, { status: 500 });
  }

  return NextResponse.json({ id: created.user.id, email, role });
}

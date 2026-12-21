"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "../../components/Sidebar";
import { useAuth } from "../../components/AuthGate";
import { supabase } from "../../lib/supabase";
import {
  ASSIGNABLE_ROLES,
  PILLARS_WITH_ROLES,
  defaultRoleForPillar,
  roleLabel,
  rolePillar,
  type Pillar,
  type UserRole,
} from "../../lib/roles";
import { PILLARS } from "../../lib/pillars";
import { deriveTempPassword } from "../../lib/tempPassword";

type Role = UserRole;

interface UserRow {
  id: string;
  email: string;
  role: Role | null;
  pillar: string | null;
  must_change_password: boolean | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  banned_until: string | null;
}

function isDeactivated(u: UserRow): boolean {
  return !!u.banned_until && new Date(u.banned_until).getTime() > Date.now();
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

async function callAdminApi(path: string, init: RequestInit) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

export default function UserManagementPage() {
  const router = useRouter();
  const { role, email: myEmail } = useAuth();
  const blocked = role !== "admin";

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createRole, setCreateRole] = useState<Role>("contractor");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Temp passwords are auto-generated (base64 of the email — see
  // lib/tempPassword.ts) rather than typed in, so we surface the result
  // here once so the admin can copy/send it.
  const [revealed, setRevealed] = useState<{ email: string; password: string } | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("admin_list_users");
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setUsers((data ?? []) as UserRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (blocked) {
      router.replace("/");
      return;
    }
    loadUsers();
  }, [blocked, router, loadUsers]);

  if (blocked) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    try {
      const result = await callAdminApi("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ email: createEmail.trim(), role: createRole }),
      });
      setShowCreate(false);
      setCreateEmail("");
      setCreateRole("contractor");
      setRevealed({ email: result.email, password: result.password });
      await loadUsers();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setCreateBusy(false);
    }
  }

  async function handleRoleChange(u: UserRow, newRole: Role) {
    if (u.email === myEmail && newRole !== "admin") {
      if (!confirm("This removes your own admin access. Continue?")) return;
    }
    setBusyId(u.id);
    setError(null);
    // pillar is implied by role (see lib/roles.ts) and the DB enforces the
    // pairing via profiles_role_pillar_check, so both must be written together.
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ role: newRole, pillar: rolePillar(newRole) })
      .eq("id", u.id);
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    await loadUsers();
  }

  async function handleServiceChange(u: UserRow, newPillar: Pillar) {
    if (newPillar === u.pillar) return;
    // Only pillars with at least one defined role are selectable in the UI
    // (see PILLARS_WITH_ROLES), so this should always resolve — but guard
    // anyway rather than writing a role/pillar pair the DB would reject.
    const newRole = defaultRoleForPillar(newPillar);
    if (!newRole) return;
    setBusyId(u.id);
    setError(null);
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ role: newRole, pillar: newPillar })
      .eq("id", u.id);
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    await loadUsers();
  }

  async function handleResetPassword(u: UserRow) {
    if (!confirm(`Reset ${u.email}'s password to a new auto-generated temp password?`)) return;
    setBusyId(u.id);
    setError(null);
    try {
      const result = await callAdminApi(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "reset-password" }),
      });
      setRevealed({ email: u.email, password: result.password });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleBan(u: UserRow) {
    const deactivated = isDeactivated(u);
    const verb = deactivated ? "reactivate" : "deactivate";
    if (!confirm(`${deactivated ? "Reactivate" : "Deactivate"} ${u.email}?`)) return;
    setBusyId(u.id);
    setError(null);
    try {
      await callAdminApi(`/api/admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: deactivated ? "unban" : "ban" }),
      });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${verb} user`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(u: UserRow) {
    if (!confirm(`Permanently delete ${u.email}? This cannot be undone.`)) return;
    setBusyId(u.id);
    setError(null);
    try {
      await callAdminApi(`/api/admin/users/${u.id}`, { method: "DELETE" });
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />

      <main style={styles.main}>
        <header style={styles.header}>
          <div>
            <div style={styles.eyebrow}>ADMIN · INTERNAL TOOL</div>
            <h1 style={styles.h1}>Users</h1>
            <div style={styles.headerSub}>
              Create logins, change roles, reset passwords, and deactivate access for the Project Tracker.
            </div>
          </div>
          <button style={styles.newButton} onClick={() => setShowCreate(true)} type="button">
            + New user
          </button>
        </header>

        {error && <div style={styles.banner}>{error}</div>}

        {revealed && (
          <div style={styles.revealBanner}>
            <div>
              Temp password for <strong>{revealed.email}</strong>:{" "}
              <code style={styles.code}>{revealed.password}</code>
              <span style={styles.revealHint}>
                {" "}
                — they&apos;ll be asked to set their own on first login.
              </span>
            </div>
            <button
              type="button"
              style={styles.linkBtn}
              onClick={() => {
                navigator.clipboard?.writeText(revealed.password);
              }}
            >
              Copy
            </button>
            <button type="button" style={styles.linkBtn} onClick={() => setRevealed(null)}>
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div style={styles.loadingText}>Loading…</div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Email</th>
                  <th style={styles.th}>Role</th>
                  <th style={styles.th}>Service</th>
                  <th style={styles.th}>Status</th>
                  <th style={styles.th}>Created</th>
                  <th style={styles.th}>Last sign-in</th>
                  <th style={styles.th}></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const deactivated = isDeactivated(u);
                  const rowBusy = busyId === u.id;
                  return (
                    <tr key={u.id} style={styles.tr}>
                      <td style={styles.td}>{u.email}</td>
                      <td style={styles.td}>
                        <select
                          value={u.role ?? ""}
                          disabled={rowBusy}
                          onChange={(e) => handleRoleChange(u, e.target.value as Role)}
                          style={styles.roleSelect}
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {roleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={styles.td}>
                        {u.role === "admin" ? (
                          <span style={styles.mutedText}>All services</span>
                        ) : (
                          <select
                            value={u.pillar ?? ""}
                            disabled={rowBusy}
                            onChange={(e) => handleServiceChange(u, e.target.value as Pillar)}
                            style={styles.roleSelect}
                          >
                            {/* Users still assigned to a removed service line keep showing it (read-only) instead of a blank select. */}
                            {u.pillar && !PILLARS.some((p) => p.slug === u.pillar) && (
                              <option value={u.pillar} disabled>
                                {u.pillar} (removed)
                              </option>
                            )}
                            {PILLARS.map((p) => {
                              const enabled = PILLARS_WITH_ROLES.includes(p.slug as Pillar);
                              return (
                                <option key={p.slug} value={p.slug} disabled={!enabled}>
                                  {p.title}
                                  {!enabled ? " (no roles yet)" : ""}
                                </option>
                              );
                            })}
                          </select>
                        )}
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <span style={deactivated ? styles.badgeOff : styles.badgeOn}>
                              {deactivated ? "Deactivated" : "Active"}
                            </span>
                            {u.must_change_password && <span style={styles.badgeWarn}>Temp password pending</span>}
                          </div>
                          {u.must_change_password && (
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                              <code style={styles.code}>{deriveTempPassword(u.email)}</code>
                              <button
                                type="button"
                                style={styles.copyBtn}
                                onClick={() => navigator.clipboard?.writeText(deriveTempPassword(u.email))}
                              >
                                Copy
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      <td style={styles.td}>{fmtDate(u.created_at)}</td>
                      <td style={styles.td}>{fmtDate(u.last_sign_in_at)}</td>
                      <td style={styles.td}>
                        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                          <button
                            style={styles.linkBtn}
                            disabled={rowBusy}
                            onClick={() => handleResetPassword(u)}
                            type="button"
                          >
                            Reset password
                          </button>
                          <button
                            style={styles.linkBtn}
                            disabled={rowBusy}
                            onClick={() => handleToggleBan(u)}
                            type="button"
                          >
                            {deactivated ? "Reactivate" : "Deactivate"}
                          </button>
                          <button
                            style={styles.dangerBtn}
                            disabled={rowBusy}
                            onClick={() => handleDelete(u)}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {users.length === 0 && (
                  <tr>
                    <td style={styles.td} colSpan={7}>
                      No users yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {showCreate && (
        <div style={styles.modalOverlay} onClick={() => !createBusy && setShowCreate(false)}>
          <form style={styles.modal} onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div style={styles.modalTitle}>New user</div>

            <label style={styles.label}>
              Email
              <input
                type="email"
                required
                autoFocus
                value={createEmail}
                onChange={(e) => setCreateEmail(e.target.value)}
                style={styles.input}
              />
            </label>
            <div style={styles.autoPasswordNote}>
              A temporary password is generated automatically from the email address —
              you&apos;ll see it right after creating the account.
            </div>
            <label style={styles.label}>
              Role
              <select
                value={createRole}
                onChange={(e) => setCreateRole(e.target.value as Role)}
                style={styles.input}
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </label>

            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button type="submit" disabled={createBusy} style={styles.newButton}>
                {createBusy ? "Creating…" : "Create user"}
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                disabled={createBusy}
                style={styles.cancelBtn}
              >
                Cancel
              </button>
            </div>
            {createError && <div style={styles.error}>{createError}</div>}
          </form>
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "48px 40px 60px", maxWidth: 1200, width: "100%", margin: "0 auto" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 32,
    gap: 20,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 2,
    color: "var(--text-muted)",
    marginBottom: 12,
  },
  h1: { fontSize: 48, fontWeight: 800, margin: 0, letterSpacing: -1 },
  headerSub: { fontSize: 14, color: "var(--text-secondary)", marginTop: 10, maxWidth: 560 },
  newButton: {
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  loadingText: { color: "var(--text-secondary)", fontSize: 13 },
  banner: {
    background: "rgba(248,113,113,0.1)",
    border: "1px solid rgba(248,113,113,0.35)",
    color: "#f87171",
    borderRadius: 8,
    padding: "10px 14px",
    fontSize: 13,
    marginBottom: 20,
  },
  revealBanner: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    background: "rgba(52,211,153,0.08)",
    border: "1px solid rgba(52,211,153,0.3)",
    color: "var(--text-primary)",
    borderRadius: 8,
    padding: "10px 14px",
    fontSize: 13,
    marginBottom: 20,
  },
  code: {
    background: "var(--navy-950)",
    border: "1px solid var(--border)",
    borderRadius: 5,
    padding: "2px 7px",
    fontSize: 12.5,
    fontFamily: "monospace",
  },
  revealHint: { color: "var(--text-muted)", fontSize: 12 },
  copyBtn: {
    background: "transparent",
    border: "1px solid var(--border)",
    color: "var(--text-muted)",
    borderRadius: 5,
    padding: "1px 7px",
    fontSize: 10.5,
    fontWeight: 700,
    cursor: "pointer",
  },
  autoPasswordNote: {
    fontSize: 12,
    color: "var(--text-muted)",
    lineHeight: 1.5,
    marginBottom: 14,
  },
  tableWrap: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    overflow: "hidden",
  },
  table: { width: "100%", borderCollapse: "collapse" },
  th: {
    textAlign: "left",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "var(--text-muted)",
    padding: "12px 16px",
    borderBottom: "1px solid var(--border)",
  },
  tr: { borderBottom: "1px solid var(--border)" },
  td: {
    padding: "12px 16px",
    fontSize: 13,
    color: "var(--text-primary)",
    verticalAlign: "middle",
  },
  roleSelect: {
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "5px 8px",
    fontSize: 12.5,
    fontWeight: 600,
  },
  mutedText: { color: "var(--text-muted)", fontSize: 12.5 },
  badgeOn: {
    fontSize: 10.5,
    fontWeight: 700,
    color: "#34d399",
    background: "rgba(52,211,153,0.12)",
    border: "1px solid rgba(52,211,153,0.3)",
    borderRadius: 999,
    padding: "2px 9px",
  },
  badgeOff: {
    fontSize: 10.5,
    fontWeight: 700,
    color: "#f87171",
    background: "rgba(248,113,113,0.1)",
    border: "1px solid rgba(248,113,113,0.3)",
    borderRadius: 999,
    padding: "2px 9px",
  },
  badgeWarn: {
    fontSize: 10.5,
    fontWeight: 700,
    color: "#fbbf24",
    background: "rgba(251,191,36,0.1)",
    border: "1px solid rgba(251,191,36,0.3)",
    borderRadius: 999,
    padding: "2px 9px",
  },
  linkBtn: {
    background: "transparent",
    border: "1px solid var(--border)",
    color: "var(--text-secondary)",
    borderRadius: 7,
    padding: "5px 10px",
    fontSize: 11.5,
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  dangerBtn: {
    background: "transparent",
    border: "1px solid rgba(248,113,113,0.35)",
    color: "#f87171",
    borderRadius: 7,
    padding: "5px 10px",
    fontSize: 11.5,
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(5,10,20,0.6)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    zIndex: 50,
  },
  modal: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: 24,
    width: "100%",
    maxWidth: 420,
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  modalTitle: { fontSize: 16, fontWeight: 800, color: "var(--text-primary)", marginBottom: 14 },
  label: {
    display: "flex",
    flexDirection: "column",
    gap: 5,
    fontSize: 11,
    fontWeight: 700,
    color: "var(--text-muted)",
    marginBottom: 14,
  },
  input: {
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: "9px 12px",
    fontSize: 13.5,
    fontWeight: 400,
  },
  cancelBtn: {
    background: "transparent",
    border: "1px solid var(--border)",
    color: "var(--text-secondary)",
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
  },
  error: { marginTop: 12, fontSize: 12, color: "#f87171" },
};

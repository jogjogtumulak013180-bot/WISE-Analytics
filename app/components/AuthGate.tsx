"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Image from "next/image";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { isUserRole, type Pillar, type UserRole } from "../lib/roles";

export type { UserRole, Pillar };

interface AuthContextValue {
  role: UserRole;
  /** The service line this role is scoped to, or null for admin (all pillars). */
  pillar: Pillar | null;
  email: string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    // Defensive fallback — every page renders inside AuthGate via the root
    // layout, so this should never actually trigger in practice.
    return {
      role: "contractor",
      pillar: "construction",
      email: null,
      signOut: () => supabase.auth.signOut(),
    };
  }
  return ctx;
}

type Status = "loading" | "signed-out" | "unauthorized" | "must-change-password" | "ready";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [role, setRole] = useState<UserRole | null>(null);
  const [pillar, setPillar] = useState<Pillar | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  async function loadProfile(session: Session) {
    const { data, error } = await supabase
      .from("profiles")
      .select("role, pillar, email, must_change_password")
      .eq("id", session.user.id)
      .single();

    if (error || !data || !isUserRole(data.role)) {
      setRole(null);
      setPillar(null);
      setStatus("unauthorized");
      return;
    }
    setRole(data.role);
    setPillar((data.pillar as Pillar | null) ?? null);
    setEmail(data.email ?? session.user.email ?? null);
    setStatus(data.must_change_password ? "must-change-password" : "ready");
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        loadProfile(data.session);
      } else {
        setStatus("signed-out");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setStatus("loading");
        loadProfile(session);
      } else {
        setRole(null);
        setPillar(null);
        setEmail(null);
        setStatus("signed-out");
      }
    });

    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setFormBusy(true);
    setFormError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: formEmail.trim(),
      password: formPassword,
    });
    setFormBusy(false);
    if (error) {
      setFormError(error.message);
    } else {
      setFormPassword("");
    }
  }

  function signOut() {
    supabase.auth.signOut();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setChangeError(null);
    if (newPassword.length < 8) {
      setChangeError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangeError("Passwords don't match.");
      return;
    }
    setChangeBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) {
      setChangeBusy(false);
      setChangeError(updateError.message);
      return;
    }
    const { error: clearError } = await supabase.rpc("clear_must_change_password");
    setChangeBusy(false);
    if (clearError) {
      setChangeError(clearError.message);
      return;
    }
    setNewPassword("");
    setConfirmPassword("");
    setStatus("ready");
  }

  if (status === "loading") {
    return (
      <div style={styles.centerScreen}>
        <div style={styles.loadingText}>Loading…</div>
      </div>
    );
  }

  if (status === "signed-out") {
    return (
      <div className="auth-screen">
        <section className="auth-story" aria-label="About WISE Analytics">
          <div className="auth-story__brand">
            <Image src="/icon.png" alt="" width={44} height={44} className="auth-story__logo" priority />
            <div>
              <div className="auth-story__name">WISE ANALYTICS</div>
              <div className="auth-story__tag">Intelligence for better decisions</div>
            </div>
          </div>
          <div className="auth-story__body">
            <div className="auth-story__kicker">One municipal intelligence workspace</div>
            <h1>See the whole project. Act on what matters.</h1>
            <p>
              Plan, monitor, and explain public infrastructure work across construction,
              water systems, development planning, and municipal operations.
            </p>
          </div>
          <div className="auth-story__meta">Project intelligence · Performance tracking · Decision support</div>
        </section>

        <div className="auth-form-wrap">
          <form onSubmit={handleLogin} className="auth-card">
            <div className="auth-card__eyebrow">Secure workspace</div>
            <h2>Welcome back</h2>
            <p className="auth-card__sub">Sign in with your assigned WISE Analytics account.</p>

            <label style={styles.label}>
              Work email
              <input
                type="email"
                required
                autoFocus
                autoComplete="email"
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                style={styles.input}
                placeholder="name@organization.gov.ph"
              />
            </label>
            <label style={styles.label}>
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={formPassword}
                onChange={(e) => setFormPassword(e.target.value)}
                style={styles.input}
                placeholder="Enter your password"
              />
            </label>

            <button type="submit" disabled={formBusy} style={styles.button} className="primary-action">
              {formBusy ? "Signing in…" : "Sign in to workspace"}
            </button>
            {formError && <div style={styles.error} role="alert">{formError}</div>}
          </form>
        </div>
      </div>
    );
  }

  if (status === "must-change-password") {
    return (
      <div style={styles.centerScreen}>
        <form onSubmit={handleChangePassword} style={styles.card}>
          <div style={styles.title}>Set a new password</div>
          <p style={styles.sub}>
            You&apos;re signed in with a temporary password. Choose a new one to
            continue — you&apos;ll only need to do this once.
          </p>

          <label style={styles.label}>
            New password
            <input
              type="password"
              required
              autoFocus
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              style={styles.input}
            />
          </label>
          <label style={styles.label}>
            Confirm new password
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              style={styles.input}
            />
          </label>

          <button type="submit" disabled={changeBusy} style={styles.button}>
            {changeBusy ? "Saving…" : "Save and continue"}
          </button>
          {changeError && <div style={styles.error}>{changeError}</div>}

          <button type="button" onClick={signOut} style={styles.linkBtn}>
            Sign out instead
          </button>
        </form>
      </div>
    );
  }

  if (status === "unauthorized") {
    return (
      <div style={styles.centerScreen}>
        <div style={styles.card}>
          <div style={styles.title}>Account not authorized</div>
          <p style={styles.sub}>
            You&apos;re signed in, but this account hasn&apos;t been assigned a role
            yet. Contact the admin to get access.
          </p>
          <button onClick={signOut} style={styles.button}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ role: role as UserRole, pillar, email, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

const styles: Record<string, React.CSSProperties> = {
  centerScreen: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--navy-950)",
    padding: 20,
  },
  loadingText: { color: "var(--text-secondary)", fontSize: 13 },
  card: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 18,
    padding: "34px 32px",
    width: "100%",
    maxWidth: 360,
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: 4,
  },
  logo: { width: 44, height: "auto", objectFit: "contain", margin: "0 auto 14px" },
  title: { fontSize: 18, fontWeight: 800, textAlign: "center", color: "var(--text-primary)" },
  sub: { fontSize: 12.5, color: "var(--text-secondary)", textAlign: "center", margin: "4px 0 20px", lineHeight: 1.5 },
  label: { display: "flex", flexDirection: "column", gap: 8, fontSize: 13, fontWeight: 650, color: "var(--text-secondary)", marginBottom: 18 },
  input: {
    background: "rgba(5, 14, 28, .72)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 11,
    padding: "12px 13px",
    fontSize: 14,
    fontWeight: 400,
  },
  button: {
    background: "linear-gradient(135deg, #5ee7f7, #69a8ff)",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 11,
    padding: "12px 16px",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
    marginTop: 4,
    width: "100%",
  },
  error: { marginTop: 12, fontSize: 12, color: "#f87171", textAlign: "center" },
  linkBtn: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: 11.5,
    cursor: "pointer",
    marginTop: 14,
    textDecoration: "underline",
  },
};

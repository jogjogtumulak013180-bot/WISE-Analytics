"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

export type UserRole = "admin" | "contractor";

interface AuthContextValue {
  role: UserRole;
  email: string | null;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    // Defensive fallback — every page renders inside AuthGate via the root
    // layout, so this should never actually trigger in practice.
    return { role: "contractor", email: null, signOut: () => supabase.auth.signOut() };
  }
  return ctx;
}

type Status = "loading" | "signed-out" | "unauthorized" | "ready";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [role, setRole] = useState<UserRole | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function loadProfile(session: Session) {
    const { data, error } = await supabase
      .from("profiles")
      .select("role, email")
      .eq("id", session.user.id)
      .single();

    if (error || !data || (data.role !== "admin" && data.role !== "contractor")) {
      setRole(null);
      setStatus("unauthorized");
      return;
    }
    setRole(data.role as UserRole);
    setEmail(data.email ?? session.user.email ?? null);
    setStatus("ready");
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

  if (status === "loading") {
    return (
      <div style={styles.centerScreen}>
        <div style={styles.loadingText}>Loading…</div>
      </div>
    );
  }

  if (status === "signed-out") {
    return (
      <div style={styles.centerScreen}>
        <form onSubmit={handleLogin} style={styles.card}>
          <img src="/logo.png" alt="WISE Analytics" style={styles.logo} />
          <div style={styles.title}>Project Tracker</div>
          <div style={styles.sub}>Sign in to continue</div>

          <label style={styles.label}>
            Email
            <input
              type="email"
              required
              autoFocus
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              style={styles.input}
            />
          </label>
          <label style={styles.label}>
            Password
            <input
              type="password"
              required
              value={formPassword}
              onChange={(e) => setFormPassword(e.target.value)}
              style={styles.input}
            />
          </label>

          <button type="submit" disabled={formBusy} style={styles.button}>
            {formBusy ? "Signing in…" : "Sign in"}
          </button>
          {formError && <div style={styles.error}>{formError}</div>}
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
    <AuthContext.Provider value={{ role: role as UserRole, email, signOut }}>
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
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: "32px 30px",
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
  label: { display: "flex", flexDirection: "column", gap: 5, fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 14 },
  input: {
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: "9px 12px",
    fontSize: 13.5,
    fontWeight: 400,
  },
  button: {
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 700,
    fontSize: 13,
    cursor: "pointer",
    marginTop: 6,
  },
  error: { marginTop: 12, fontSize: 12, color: "#f87171", textAlign: "center" },
};

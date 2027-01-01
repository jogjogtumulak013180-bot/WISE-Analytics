"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CORE_SERVICES, canAccessPath } from "../lib/services";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthGate";

interface SidebarProps {
  variant: "root" | "secondary";
  activeView?: string;
  onSelectView?: (view: string) => void;
  overviewCount?: number;
}

export default function Sidebar({ variant }: SidebarProps) {
  const pathname = usePathname();
  const { role, pillar, email, signOut } = useAuth();
  const visibleLinks = CORE_SERVICES.filter((service) => canAccessPath(role, pillar, service.href));
  const [newInquiryCount, setNewInquiryCount] = useState(0);

  useEffect(() => {
    if (role !== "admin") {
      setNewInquiryCount(0);
      return;
    }
    supabase
      .from("inquiries")
      .select("id", { count: "exact", head: true })
      .eq("status", "new")
      .then(({ count }) => setNewInquiryCount(count ?? 0));
  }, [role]);

  return (
    <header className="app-navbar" style={styles.navbar}>
      <div className="app-navbar-row" style={styles.row}>
        <Link href="/" style={{ textDecoration: "none" }}>
          <div style={styles.brandRow}>
            <img src="/logo.png" alt="WISE Analytics — Intelligence for Better Decisions" style={styles.brandMark} />
            <div style={styles.brandTextWrap}>
              <span style={styles.brandLabel}>WISE App</span>
              <span style={styles.brandDot} />
            </div>
          </div>
        </Link>

        <nav className="app-navbar-pills" style={styles.pillRow}>
          <Link href="/" style={{ textDecoration: "none" }}>
            <div style={pillStyle(pathname === "/", "var(--teal-400)")}>
              <span>Home</span>
            </div>
          </Link>

          {role === "admin" && (
            <Link href="/admin/inquiries" style={{ textDecoration: "none" }}>
              <div style={pillStyle(pathname?.startsWith("/admin/inquiries") ?? false, "#38bdf8")}>
                <span>Inquiries</span>
                <span style={styles.pillCount}>{newInquiryCount}</span>
              </div>
            </Link>
          )}

          {visibleLinks.map((service) => {
            const active =
              service.href === "/water-supply"
                ? pathname?.startsWith("/water-supply") || pathname?.startsWith("/water-systems")
                : pathname?.startsWith(service.href) ?? false;
            return (
              <Link key={service.href} href={service.href} style={{ textDecoration: "none" }}>
                <div style={pillStyle(!!active, service.accent)}>
                  <span style={{ fontSize: 14 }}>{service.icon}</span>
                  <span>{service.title}</span>
                </div>
              </Link>
            );
          })}

          {role === "admin" && (
            <Link href="/admin/users" style={{ textDecoration: "none" }}>
              <div style={pillStyle(pathname?.startsWith("/admin/users") ?? false, "#a78bfa")}>
                <span style={{ fontSize: 14 }}>👤</span>
                <span>Users</span>
              </div>
            </Link>
          )}

          <div style={styles.userRow}>
            {email && <span style={styles.userEmail}>{email}</span>}
            <button onClick={signOut} style={styles.signOutBtn} type="button">
              Sign out
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}

function pillStyle(active: boolean, accent: string): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "7px 12px",
    borderRadius: 999,
    border: `1px solid ${active ? accent : "var(--border)"}`,
    cursor: "pointer",
    fontSize: 12,
    fontWeight: 600,
    whiteSpace: "nowrap",
    flexShrink: 0,
    background: active ? `${accent}1a` : "transparent",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
  };
}

const styles: Record<string, React.CSSProperties> = {
  navbar: {
    width: "100%",
    borderBottom: "1px solid var(--border)",
    padding: "16px 40px",
    position: "sticky",
    top: 0,
    zIndex: 10,
    background: "var(--navy-950)",
    overflowX: "auto",
  },
  row: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 24,
    flexWrap: "nowrap",
    minWidth: "max-content",
  },
  brandRow: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
  },
  brandMark: {
    width: 36,
    height: "auto",
    objectFit: "contain",
    flexShrink: 0,
  },
  brandTextWrap: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  brandLabel: {
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    color: "var(--text-secondary)",
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    background: "var(--teal-400)",
    flexShrink: 0,
  },
  pillCount: {
    fontSize: 10,
    fontWeight: 700,
    color: "inherit",
    background: "rgba(255,255,255,0.08)",
    borderRadius: 10,
    padding: "1px 7px",
  },
  pillRow: {
    display: "flex",
    flexWrap: "nowrap",
    gap: 6,
    justifyContent: "flex-end",
    flexShrink: 0,
  },
  userRow: {
    display: "inline-flex",
    alignItems: "center",
    gap: 10,
    marginLeft: 8,
    paddingLeft: 14,
    borderLeft: "1px solid var(--border)",
    flexShrink: 0,
  },
  userEmail: {
    fontSize: 11.5,
    color: "var(--text-muted)",
    whiteSpace: "nowrap",
  },
  signOutBtn: {
    background: "transparent",
    color: "var(--text-secondary)",
    border: "1px solid var(--border)",
    borderRadius: 999,
    padding: "6px 12px",
    fontSize: 11.5,
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
};

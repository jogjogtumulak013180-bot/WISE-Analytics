"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import type { CapabilityGroup, CapabilityItem } from "../lib/waterSystems";
import { useAuth } from "./AuthGate";

interface CapabilityDashboardProps {
  hubTitle: string;
  hubHref: string;
  group: CapabilityGroup;
  item: CapabilityItem;
  children?: React.ReactNode;
}

export default function CapabilityDashboard({
  hubTitle,
  hubHref,
  group,
  item,
  children,
}: CapabilityDashboardProps) {
  const router = useRouter();
  const { role, pillar } = useAuth();
  const blocked = role !== "admin" && hubHref !== `/${pillar}`;

  useEffect(() => {
    if (blocked) router.replace(pillar ? `/${pillar}` : "/");
  }, [blocked, pillar, router]);

  if (blocked) return null;

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />

      <main style={styles.main} className="dashboard-main">
        <div style={styles.breadcrumb}>
          <Link href={hubHref} style={styles.crumbLink}>
            {hubTitle}
          </Link>
          <span style={{ margin: "0 6px" }}>/</span>
          <span>{group.title}</span>
        </div>

        <div style={styles.titleRow}>
          <div>
            <div style={styles.eyebrow}>ANALYTICS DASHBOARD</div>
            <h1 style={styles.h1}>{item.title}</h1>
          </div>
          <Link href={hubHref} style={styles.backLink}>All {hubTitle} dashboards</Link>
        </div>

        {children ?? (
          <div style={styles.placeholder}>
            <div style={styles.placeholderMark} aria-hidden="true">{item.title.slice(0, 1)}</div>
            <div style={{ fontWeight: 700, marginBottom: 8, color: "var(--text-primary)", fontSize: 18 }}>Dashboard in development</div>
            <div style={{ fontSize: 14, color: "var(--text-secondary)", maxWidth: 520, lineHeight: 1.65 }}>
              {item.title} will consolidate the key measures for {group.title.toLowerCase()} here.
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "46px 40px 72px", maxWidth: 1320, width: "100%", margin: "0 auto" },
  breadcrumb: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 1,
    color: "var(--text-muted)",
    marginBottom: 24,
  },
  crumbLink: { color: "var(--teal-400)", textDecoration: "none" },
  titleRow: { display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 24, marginBottom: 30 },
  eyebrow: { color: "var(--teal-400)", fontSize: 12, fontWeight: 750, letterSpacing: 1.8, marginBottom: 9 },
  h1: { fontSize: "clamp(2rem, 4vw, 3.6rem)", lineHeight: 1.04, fontWeight: 800, letterSpacing: "-0.045em", margin: 0 },
  backLink: { color: "var(--text-secondary)", textDecoration: "none", fontSize: 13, fontWeight: 650, paddingBottom: 7 },
  placeholder: {
    textAlign: "center",
    padding: "74px 22px",
    color: "var(--text-muted)",
    background: "linear-gradient(145deg, rgba(18,33,58,.7), rgba(9,20,36,.82))",
    border: "1px solid var(--border)",
    borderRadius: 18,
  },
  placeholderMark: { width: 48, height: 48, display: "grid", placeItems: "center", margin: "0 auto 18px", borderRadius: 14, background: "rgba(94,231,247,.1)", border: "1px solid rgba(94,231,247,.2)", color: "var(--teal-400)", fontSize: 18, fontWeight: 800 },
};

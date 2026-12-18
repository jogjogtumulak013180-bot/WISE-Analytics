"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import type { CapabilityGroup } from "../lib/waterSystems";
import { PILLARS } from "../lib/pillars";
import { useAuth } from "./AuthGate";

interface CapabilityHubProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  groups: CapabilityGroup[];
  basePath: string;
}

export default function CapabilityHub({ eyebrow, title, subtitle, groups, basePath }: CapabilityHubProps) {
  const router = useRouter();
  const { role, pillar } = useAuth();
  const blocked = role !== "admin" && basePath !== `/${pillar}`;

  useEffect(() => {
    if (blocked) router.replace(pillar ? `/${pillar}` : "/");
  }, [blocked, pillar, router]);

  function handleJump(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = e.target.value;
    if (!value) return;
    router.push(`${basePath}/${value}`);
    e.target.value = "";
  }

  if (blocked) return null;

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />

      <main style={styles.main} className="hub-main">
        <header style={styles.header} className="hub-header">
          <div>
            <div style={styles.eyebrow}>{eyebrow}</div>
            <h1 style={styles.h1}>{title}</h1>
            <div style={styles.headerSub}>{subtitle}</div>
          </div>

          <div style={{ display: "flex", gap: 10, flexShrink: 0 }}>
            <Link
              href={`/projects/new?pillar=${
                PILLARS.find((p) => p.basePath === basePath)?.slug ?? ""
              }`}
              style={styles.newButton}
              className="primary-action"
            >
              ＋ Create project
            </Link>
          <select
            defaultValue=""
            onChange={handleJump}
            style={styles.dropdown}
            aria-label="Open a capability dashboard"
          >
            <option value="" disabled>
              Open a dashboard…
            </option>
            {groups.map((group) => (
              <optgroup key={group.slug} label={group.title}>
                {group.items.map((item) => (
                  <option key={item.slug} value={`${group.slug}/${item.slug}`}>
                    {item.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          </div>
        </header>

        {groups.map((group) => (
          <section key={group.slug} style={{ marginBottom: 28 }}>
            <div style={styles.groupHeader}>
              <h2 style={styles.groupTitle}>{group.title}</h2>
              <Link
                href={`/import/${
                  PILLARS.find((p) => p.basePath === basePath)?.slug ?? ""
                }/${group.slug}`}
                style={styles.importButton}
              >
                ⬆ Import Data
              </Link>
            </div>
            <div style={styles.grid}>
              {group.items.map((item) => (
                <Link key={item.slug} href={`${basePath}/${group.slug}/${item.slug}`} style={styles.card} className="hub-card">
                  <span>{item.title}</span>
                  <span style={styles.cardArrow} aria-hidden="true">↗</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "54px 40px 72px", maxWidth: 1320, width: "100%", margin: "0 auto" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 42,
    gap: 20,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 2,
    color: "var(--teal-400)",
    marginBottom: 12,
  },
  h1: { fontSize: "clamp(2.35rem, 5vw, 4.6rem)", lineHeight: 1.02, fontWeight: 800, margin: 0, letterSpacing: "-0.055em" },
  headerSub: { fontSize: 16, color: "var(--text-secondary)", marginTop: 14, maxWidth: 620, lineHeight: 1.6 },
  newButton: {
    background: "linear-gradient(135deg, #5ee7f7, #69a8ff)",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 11,
    padding: "11px 16px",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
    textDecoration: "none",
    whiteSpace: "nowrap",
  },
  dropdown: {
    background: "rgba(11,23,41,.84)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 11,
    padding: "11px 14px",
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
    flexShrink: 0,
    maxWidth: 240,
  },
  groupHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
    paddingBottom: 11,
    borderBottom: "1px solid var(--border)",
  },
  groupTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: "var(--text-primary)",
    margin: 0,
  },
  importButton: {
    color: "var(--teal-400)",
    border: "1px solid var(--teal-500)",
    borderRadius: 9,
    padding: "7px 12px",
    fontWeight: 700,
    fontSize: 12,
    textDecoration: "none",
    whiteSpace: "nowrap",
    flexShrink: 0,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: 12,
  },
  card: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    minHeight: 64,
    background: "linear-gradient(150deg, rgba(18,33,58,.82), rgba(10,22,39,.88))",
    border: "1px solid var(--border)",
    borderRadius: 14,
    padding: "15px 16px",
    color: "var(--text-primary)",
    textDecoration: "none",
    fontSize: 14,
    fontWeight: 600,
  },
  cardArrow: { color: "var(--teal-400)", fontSize: 16, opacity: .78 },
};

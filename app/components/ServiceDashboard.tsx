"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import { useAuth } from "./AuthGate";
import { supabase, type WaProject } from "../lib/supabase";
import { canAccessPath, homePathForPillar, type CoreService } from "../lib/services";

export interface DashboardTool {
  href: string;
  title: string;
  group?: string;
}

export interface DashboardKpi {
  label: string;
  value: string;
  hint?: string;
}

interface ServiceDashboardProps {
  service: CoreService;
  tools: DashboardTool[];
  extraKpis?: DashboardKpi[];
  emptyHint?: string;
  parentHref?: string;
  parentLabel?: string;
}

export default function ServiceDashboard({
  service,
  tools,
  extraKpis = [],
  emptyHint,
  parentHref,
  parentLabel,
}: ServiceDashboardProps) {
  const router = useRouter();
  const { role, pillar } = useAuth();
  const blocked = !canAccessPath(role, pillar, service.href);
  const [projects, setProjects] = useState<WaProject[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (blocked) router.replace(homePathForPillar(pillar));
  }, [blocked, pillar, router]);

  useEffect(() => {
    if (!service.pillar) {
      setProjects([]);
      setLoading(false);
      return;
    }
    supabase
      .from("wa_projects")
      .select("*")
      .eq("pillar", service.pillar)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setProjects((data as WaProject[]) ?? []);
        setLoading(false);
      });
  }, [service.pillar]);

  const stats = useMemo(() => {
    const total = projects.length;
    const ongoing = projects.filter((p) => p.status === "Ongoing").length;
    const completed = projects.filter((p) => p.status === "Completed").length;
    const avg =
      total === 0 ? null : Math.round(projects.reduce((s, p) => s + (p.progress ?? 0), 0) / total);
    return { total, ongoing, completed, avg };
  }, [projects]);

  if (blocked) return null;

  const kpis: DashboardKpi[] = [
    { label: "Projects", value: loading ? "…" : String(stats.total) },
    { label: "Ongoing", value: loading ? "…" : String(stats.ongoing) },
    { label: "Completed", value: loading ? "…" : String(stats.completed) },
    {
      label: "Avg. progress",
      value: loading ? "…" : stats.avg === null ? "—" : `${stats.avg}%`,
      hint: stats.total === 0 ? "No projects yet" : undefined,
    },
    ...extraKpis,
  ];

  const grouped = tools.reduce<Record<string, DashboardTool[]>>((acc, tool) => {
    const key = tool.group ?? "Tools";
    acc[key] = acc[key] ? [...acc[key], tool] : [tool];
    return acc;
  }, {});

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />
      <main style={styles.main}>
        <div style={styles.eyebrow}>
          {parentHref && parentLabel ? (
            <>
              <Link href={parentHref} style={styles.crumb}>
                {parentLabel}
              </Link>
              {" / "}
            </>
          ) : (
            "WISE APP · "
          )}
          {parentHref ? service.title : service.eyebrow}
        </div>
        <h1 style={styles.h1}>{service.title}</h1>
        <p style={styles.sub}>{service.summary}</p>

        <section style={styles.kpiRow}>
          {kpis.map((kpi) => (
            <div key={kpi.label} style={styles.kpi}>
              <div style={styles.kpiValue}>{kpi.value}</div>
              <div style={styles.kpiLabel}>{kpi.label}</div>
              {kpi.hint && <div style={styles.kpiHint}>{kpi.hint}</div>}
            </div>
          ))}
        </section>

        {!loading && stats.total === 0 && (
          <div style={styles.empty}>
            {emptyHint ?? "No projects are recorded for this service yet."}
          </div>
        )}

        {Object.entries(grouped).map(([group, items]) => (
          <section key={group} style={{ marginBottom: 24 }}>
            <h2 style={styles.groupTitle}>{group}</h2>
            <div style={styles.grid}>
              {items.map((tool) => (
                <Link key={tool.href} href={tool.href} style={styles.card}>
                  {tool.title}
                </Link>
              ))}
            </div>
          </section>
        ))}

        {service.pillar && (
          <div style={{ marginBottom: 18 }}>
            <Link href={`/projects/new?pillar=${service.pillar}`} style={styles.newBtn}>
              + New Project
            </Link>
          </div>
        )}

        <p style={styles.roadmap}>{service.roadmap}</p>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "48px 40px 60px", maxWidth: 1200, width: "100%", margin: "0 auto" },
  eyebrow: { fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--text-muted)", marginBottom: 12 },
  crumb: { color: "var(--teal-400)", textDecoration: "none" },
  h1: { fontSize: 42, fontWeight: 800, margin: 0, letterSpacing: -1 },
  sub: { fontSize: 14, color: "var(--text-secondary)", margin: "10px 0 24px", maxWidth: 640 },
  kpiRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 22 },
  kpi: { background: "var(--navy-900)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 18px" },
  kpiValue: { fontSize: 24, fontWeight: 800 },
  kpiLabel: { fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--text-muted)", marginTop: 4, textTransform: "uppercase" },
  kpiHint: { fontSize: 11, color: "var(--text-secondary)", marginTop: 4 },
  empty: {
    background: "var(--navy-900)",
    border: "1px dashed var(--border)",
    borderRadius: 12,
    padding: "18px 16px",
    color: "var(--text-muted)",
    fontSize: 13,
    marginBottom: 22,
  },
  groupTitle: { fontSize: 14, fontWeight: 700, margin: "0 0 10px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 },
  card: {
    display: "block",
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "12px 14px",
    color: "var(--text-primary)",
    textDecoration: "none",
    fontSize: 13,
    fontWeight: 500,
  },
  newBtn: {
    display: "inline-block",
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    borderRadius: 8,
    padding: "10px 16px",
    fontWeight: 700,
    fontSize: 13,
    textDecoration: "none",
  },
  roadmap: { fontSize: 13, color: "var(--text-muted)", maxWidth: 640, lineHeight: 1.5 },
};

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "../lib/supabase";

export interface Kpi { label: string; value: string; hint?: string }
export interface Series { name: string; points: { x: string; y: number }[] }
export interface Payload {
  kpis: Kpi[];
  chart?: { title: string; kind: "line" | "bar"; series: Series[] };
  table?: { title: string; columns: string[]; rows: (string | number)[][] };
  note?: string;
  error?: string;
}
interface ProjectOpt { id: string; name: string }

const PALETTE = ["#2dd4bf", "#38bdf8", "#f59e0b", "#a78bfa", "#f472b6", "#4ade80", "#fb7185", "#facc15"];

/**
 * Calls /api/analytics with the signed-in user's access token attached.
 * The route needs it because the pm_ and core_ RPCs require an authenticated
 * auth.uid(); without the header every dashboard comes back empty.
 */
export async function fetchAnalytics({
  pillar,
  group,
  item,
  projectId,
}: {
  pillar: string;
  group: string;
  item: string;
  projectId: string;
}): Promise<Payload> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(
    `/api/analytics?pillar=${pillar}&group=${group}&item=${item}&project=${projectId}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} }
  );
  return (await res.json()) as Payload;
}

export default function AnalyticsPanel({
  pillar,
  group,
  item,
  matchSubPillar = true,
  renderExtra,
}: {
  pillar: string;
  group: string;
  item: string;
  /** false when every sub-pillar of this pillar shares one project_id's data
   *  (Construction: Project Delivery + Schedule & Cost Control both write into
   *  the same project's core_pm tables) — show all of the pillar's projects,
   *  not just ones created under this exact sub_pillar. */
  matchSubPillar?: boolean;
  /** optional block rendered under the project toolbar, above the KPIs —
   *  gets the currently-selected project id and a refresh callback. */
  renderExtra?: (ctx: { projectId: string; refresh: () => void }) => React.ReactNode;
}) {
  const search = useSearchParams();
  const [projects, setProjects] = useState<ProjectOpt[]>([]);
  const [projectId, setProjectId] = useState(search.get("project") ?? "");
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let q = supabase.from("wa_projects").select("id, name").eq("pillar", pillar);
    if (matchSubPillar) q = q.eq("sub_pillar", group);
    q.order("created_at", { ascending: false }).then(({ data }) => {
      const opts = (data as ProjectOpt[]) ?? [];
      setProjects(opts);
      setProjectId((prev) => prev || opts[0]?.id || "");
    });
  }, [pillar, group, matchSubPillar]);

  const [refreshTick, setRefreshTick] = useState(0);
  const refresh = () => setRefreshTick((n) => n + 1);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    fetchAnalytics({ pillar, group, item, projectId })
      .then((j) => setPayload(j))
      .catch((e) => setPayload({ kpis: [], error: String(e) }))
      .finally(() => setLoading(false));
  }, [pillar, group, item, projectId, refreshTick]);

  if (projects.length === 0) {
    return (
      <div style={styles.empty}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>No projects yet</div>
        <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 16 }}>
          Create a project under this sub-pillar and import its data workbook —
          one import populates every dashboard here.
        </div>
        <Link href={`/projects/new?pillar=${pillar}`} style={styles.button}>
          + New Project
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div style={styles.toolbar}>
        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)" }}>
          PROJECT{" "}
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            style={styles.select}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {projectId && (
          <Link href={`/projects/${projectId}/import`} style={styles.ghost}>
            Import / update data
          </Link>
        )}
      </div>

      {projectId && renderExtra && renderExtra({ projectId, refresh })}

      <DashboardSections payload={payload} loading={loading} />
    </div>
  );
}

/** Renders the kpis/chart/table of a dashboard Payload — shared between the
 *  generic AnalyticsPanel (with project picker) and single-project workspaces
 *  like ConstructionProjectWorkspace (fixed project, tabbed dashboards). */
export function DashboardSections({ payload, loading }: { payload: Payload | null; loading?: boolean }) {
  return (
    <>
      {loading && <div style={styles.note}>Computing…</div>}

      {!loading && payload?.error && <div style={styles.note}>Error: {payload.error}</div>}
      {!loading && payload?.note && <div style={styles.note}>{payload.note}</div>}

      {!loading && payload && payload.kpis.length > 0 && (
        <div style={styles.kpiRow}>
          {payload.kpis.map((k, i) => (
            <div key={i} style={styles.kpi}>
              <div style={styles.kpiValue}>{k.value}</div>
              <div style={styles.kpiLabel}>{k.label}</div>
              {k.hint && <div style={styles.kpiHint}>{k.hint}</div>}
            </div>
          ))}
        </div>
      )}

      {!loading && payload?.chart && payload.chart.series.some((s) => s.points.length > 0) && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>{payload.chart.title}</div>
          <Chart kind={payload.chart.kind} series={payload.chart.series} />
          <div style={styles.legend}>
            {payload.chart.series.map((s, i) => (
              <span key={s.name} style={{ marginRight: 14 }}>
                <span
                  style={{
                    display: "inline-block",
                    width: 10,
                    height: 10,
                    borderRadius: 2,
                    background: PALETTE[i % PALETTE.length],
                    marginRight: 5,
                  }}
                />
                {s.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {!loading && payload?.table && payload.table.rows.length > 0 && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>{payload.table.title}</div>
          <div style={{ overflowX: "auto" }}>
            <table style={styles.table}>
              <thead>
                <tr>
                  {payload.table.columns.map((c) => (
                    <th key={c} style={styles.th}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {payload.table.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((cell, j) => (
                      <td key={j} style={{ ...styles.td, textAlign: j === 0 ? "left" : "right" }}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

function Chart({ kind, series }: { kind: "line" | "bar"; series: Series[] }) {
  const W = 900;
  const H = 360;
  const PAD = { l: 60, r: 20, t: 24, b: 40 };

  const { xs, maxY } = useMemo(() => {
    const xset: string[] = [];
    let my = 0;
    for (const s of series) {
      for (const p of s.points) {
        if (!xset.includes(p.x)) xset.push(p.x);
        if (p.y > my) my = p.y;
      }
    }
    return { xs: xset, maxY: my || 1 };
  }, [series]);

  const x = (i: number) =>
    PAD.l + (xs.length <= 1 ? 0 : (i * (W - PAD.l - PAD.r)) / (xs.length - 1));
  const xBand = (i: number) => PAD.l + ((i + 0.5) * (W - PAD.l - PAD.r)) / xs.length;
  const y = (v: number) => H - PAD.b - (v / maxY) * (H - PAD.t - PAD.b);

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(maxY * f));

  const smoothLinePath = (line: Series) => {
    const coords = line.points.map((point) => ({
      x: x(xs.indexOf(point.x)),
      y: y(point.y),
    }));
    if (coords.length === 0) return "";
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

    let path = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 1; i < coords.length - 1; i += 1) {
      const current = coords[i];
      const next = coords[i + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      path += ` Q ${current.x} ${current.y} ${midX} ${midY}`;
    }
    const last = coords[coords.length - 1];
    path += ` T ${last.x} ${last.y}`;
    return path;
  };

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="Projected and actual cumulative progress S-Curve"
      style={{ display: "block", width: "100%", height: "auto", minHeight: 340 }}
    >
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="rgba(148,163,184,.15)" />
          <text x={PAD.l - 8} y={y(t) + 4} fontSize={10} fill="#94a3b8" textAnchor="end">
            {t.toLocaleString()}
          </text>
        </g>
      ))}
      {xs.map((lbl, i) => (
        <text
          key={lbl + i}
          x={kind === "bar" ? xBand(i) : x(i)}
          y={H - 8}
          fontSize={10}
          fill="#94a3b8"
          textAnchor="middle"
        >
          {lbl}
        </text>
      ))}
      {kind === "bar"
        ? series.map((s, si) => {
            const bw = ((W - PAD.l - PAD.r) / xs.length) * (0.7 / series.length);
            return s.points.map((p) => {
              const xi = xs.indexOf(p.x);
              return (
                <rect
                  key={s.name + p.x}
                  x={xBand(xi) - (bw * series.length) / 2 + si * bw}
                  y={y(p.y)}
                  width={bw}
                  height={H - PAD.b - y(p.y)}
                  fill={PALETTE[si % PALETTE.length]}
                  rx={2}
                />
              );
            });
          })
        : series.map((s, si) => {
            return (
              <g key={s.name}>
                <path
                  d={smoothLinePath(s)}
                  fill="none"
                  stroke={PALETTE[si % PALETTE.length]}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {s.points.map((p) => (
                  <circle
                    key={p.x}
                    cx={x(xs.indexOf(p.x))}
                    cy={y(p.y)}
                    r={3.4}
                    fill={PALETTE[si % PALETTE.length]}
                  />
                ))}
              </g>
            );
          })}
    </svg>
  );
}

const styles: Record<string, React.CSSProperties> = {
  toolbar: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, gap: 12 },
  select: {
    background: "var(--navy-900)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: "8px 12px",
    fontSize: 13,
    marginLeft: 8,
  },
  ghost: {
    color: "var(--teal-400)",
    border: "1px solid var(--teal-500)",
    borderRadius: 8,
    padding: "8px 14px",
    fontWeight: 700,
    fontSize: 12,
    textDecoration: "none",
    whiteSpace: "nowrap",
  },
  button: {
    display: "inline-block",
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    borderRadius: 8,
    padding: "10px 18px",
    fontWeight: 700,
    fontSize: 13,
    textDecoration: "none",
  },
  empty: {
    textAlign: "center",
    padding: "60px 20px",
    background: "var(--navy-900)",
    border: "1px dashed var(--border)",
    borderRadius: 12,
  },
  note: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "14px 16px",
    fontSize: 13,
    color: "var(--text-secondary)",
    marginBottom: 16,
  },
  kpiRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, marginBottom: 18 },
  kpi: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  },
  kpiValue: { fontSize: 22, fontWeight: 800, letterSpacing: -0.3 },
  kpiLabel: { fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--text-muted)", marginTop: 4, textTransform: "uppercase" },
  kpiHint: { fontSize: 11, color: "var(--text-secondary)", marginTop: 4 },
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "18px 20px",
    marginBottom: 18,
  },
  cardTitle: { fontSize: 13, fontWeight: 700, marginBottom: 12 },
  legend: { fontSize: 12, color: "var(--text-secondary)", marginTop: 8 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 },
  th: {
    textAlign: "left",
    padding: "8px 10px",
    borderBottom: "1px solid var(--border)",
    color: "var(--text-muted)",
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  td: { padding: "7px 10px", borderBottom: "1px solid rgba(148,163,184,.08)" },
};

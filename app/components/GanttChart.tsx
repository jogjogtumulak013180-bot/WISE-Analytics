"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { monthsBetween, todayIso } from "../lib/scheduleMath";

interface ItemScheduleRow {
  item_no: string;
  description: string;
  seq: number;
  start_date: string;
  duration_months: number;
  start_month_offset: number;
  end_month_offset: number;
}
interface ProgressRow { item_no: string; period: string; actual_pct: number | null }

const ROW_H = 26;
const LABEL_W = 260;
const CHART_W = 900;
const TOP_PAD = 26;

export default function GanttChart({ projectId }: { projectId: string }) {
  const [rows, setRows] = useState<ItemScheduleRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      supabase.rpc("pm_item_schedule", { p_project_id: projectId }),
      supabase.rpc("pm_progress_actuals", { p_project_id: projectId }),
    ]).then(([itemsRes, progressRes]) => {
      const itemRows = ((itemsRes.data ?? []) as any[]).map((r) => ({
        item_no: r.item_no,
        description: r.description,
        seq: Number(r.seq),
        start_date: r.start_date,
        duration_months: Number(r.duration_months),
        start_month_offset: Number(r.start_month_offset),
        end_month_offset: Number(r.end_month_offset),
      })) as ItemScheduleRow[];
      itemRows.sort((a, b) => a.seq - b.seq);
      setRows(itemRows);
      setProgress((progressRes.data ?? []) as ProgressRow[]);
      setLoading(false);
    });
  }, [projectId]);

  if (loading) return <div style={styles.msg}>Loading Gantt chart…</div>;
  if (rows.length === 0) return null;

  const lastActualByItem: Record<string, number> = {};
  const lastPeriodByItem: Record<string, string> = {};
  for (const p of progress) {
    if (p.actual_pct == null) continue;
    if (!lastPeriodByItem[p.item_no] || p.period > lastPeriodByItem[p.item_no]) {
      lastPeriodByItem[p.item_no] = p.period;
      lastActualByItem[p.item_no] = p.actual_pct;
    }
  }

  const duration = Math.max(rows[0].duration_months, 0.1);
  const startDate = rows[0].start_date;
  const todayOffset = monthsBetween(startDate, todayIso());

  const H = TOP_PAD + rows.length * ROW_H + 10;
  const W = LABEL_W + CHART_W + 12;

  const xForMonth = (m: number) => LABEL_W + Math.max(0, Math.min(m, duration)) * (CHART_W / duration);
  const monthTicks = Array.from({ length: Math.ceil(duration) + 1 }, (_, i) => i);

  return (
    <div style={styles.card}>
      <div style={styles.cardTitle}>Gantt Chart — Planned Schedule by Item</div>
      <p style={styles.p}>
        Each bar spans a POW item&apos;s planned start-to-finish window within
        the overall contract duration — derived from the same cost-weighted
        schedule as the S-curve above, no separate input needed. The filled
        portion shows that item&apos;s latest recorded actual % complete; the
        dashed line marks today.
      </p>
      <div style={{ overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ display: "block", width: "100%", maxWidth: 1360, height: "auto", minWidth: 820 }}
        >
          {monthTicks.map((m) => (
            <g key={m}>
              <line x1={xForMonth(m)} x2={xForMonth(m)} y1={TOP_PAD - 4} y2={H - 6} stroke="rgba(148,163,184,.12)" />
              <text x={xForMonth(m)} y={TOP_PAD - 10} fontSize={10} fill="#94a3b8" textAnchor="middle">
                M{m}
              </text>
            </g>
          ))}
          {todayOffset >= 0 && todayOffset <= duration && (
            <line
              x1={xForMonth(todayOffset)}
              x2={xForMonth(todayOffset)}
              y1={TOP_PAD - 4}
              y2={H - 6}
              stroke="#f59e0b"
              strokeWidth={1.5}
              strokeDasharray="4 3"
            />
          )}
          {rows.map((r, i) => {
            const y = TOP_PAD + i * ROW_H;
            const barX = xForMonth(r.start_month_offset);
            const barEndX = xForMonth(r.end_month_offset);
            const barW = Math.max(2, barEndX - barX);
            const actualPct = lastActualByItem[r.item_no] ?? 0;
            const filledW = barW * (Math.min(actualPct, 100) / 100);
            const label =
              r.description.length > 34 ? `${r.description.slice(0, 34)}…` : r.description;
            return (
              <g key={r.item_no}>
                <text x={4} y={y + ROW_H / 2 + 4} fontSize={10} fill="#e2e8f0">
                  {r.item_no} {label}
                </text>
                <rect
                  x={barX}
                  y={y + 5}
                  width={barW}
                  height={ROW_H - 12}
                  rx={3}
                  fill="rgba(45,212,191,0.18)"
                  stroke="rgba(45,212,191,0.4)"
                />
                {filledW > 0 && (
                  <rect x={barX} y={y + 5} width={filledW} height={ROW_H - 12} rx={3} fill="#2dd4bf" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "18px 20px",
    marginBottom: 18,
  },
  cardTitle: { fontSize: 13, fontWeight: 700, marginBottom: 8 },
  p: { fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px", lineHeight: 1.5, maxWidth: 640 },
  msg: { fontSize: 12, color: "var(--text-secondary)" },
};

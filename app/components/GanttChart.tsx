"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { monthsBetween, plannedPctForItem, todayIso } from "../lib/scheduleMath";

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

  // Latest recorded actual % per item.
  const lastActualByItem: Record<string, number> = {};
  const lastPeriodByItem: Record<string, string> = {};
  for (const p of progress) {
    if (p.actual_pct == null) continue;
    if (!lastPeriodByItem[p.item_no] || p.period > lastPeriodByItem[p.item_no]) {
      lastPeriodByItem[p.item_no] = p.period;
      lastActualByItem[p.item_no] = p.actual_pct;
    }
  }
  const hasAnyActual = Object.keys(lastActualByItem).length > 0;

  const duration = Math.max(rows[0].duration_months, 0.1);
  const startDate = rows[0].start_date;
  const elapsed = monthsBetween(startDate, todayIso());
  const todayLeftPct = Math.max(0, Math.min(100, (elapsed / duration) * 100));

  const monthTicks = Array.from({ length: Math.ceil(duration) + 1 }, (_, i) => i);

  return (
    <div style={styles.card}>
      <div style={styles.cardTitle}>Gantt Chart — Planned vs. Actual by Item</div>
      <p style={styles.p}>
        The upper bar of each row is the item&apos;s planned start-to-finish
        window within the contract duration, derived from the same cost-weighted
        schedule as the S-curve. The lower bar is actual progress recorded on the
        Actual Accomplishment tab, drawn against the same window so slippage is
        visible per item. The dashed line marks today.
      </p>

      <div style={styles.legend}>
        <span style={styles.legendItem}>
          <span style={{ ...styles.swatch, background: "rgba(45,212,191,.22)", border: "1px solid rgba(45,212,191,.55)" }} />
          Planned
        </span>
        <span style={styles.legendItem}>
          <span style={{ ...styles.swatch, background: "#2dd4bf" }} />
          Actual
        </span>
        <span style={styles.legendItem}>
          <span style={{ ...styles.swatch, background: "transparent", borderLeft: "2px dashed #f59e0b", width: 0 }} />
          Today
        </span>
      </div>

      {!hasAnyActual && (
        <div style={styles.emptyNote}>
          No actual accomplishment recorded yet — actual bars appear once
          progress is entered on the Actual Accomplishment tab.
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 620 }}>
          {/* Month scale */}
          <div style={styles.row}>
            <div style={styles.labelCol} />
            <div style={{ ...styles.trackCol, height: 18 }}>
              {monthTicks.map((m) => (
                <div
                  key={m}
                  style={{
                    position: "absolute",
                    left: `${(m / duration) * 100}%`,
                    transform: "translateX(-50%)",
                    fontSize: 10.5,
                    color: "var(--text-muted)",
                    whiteSpace: "nowrap",
                  }}
                >
                  M{m}
                </div>
              ))}
            </div>
            <div style={styles.pctCol} />
          </div>

          {rows.map((r) => {
            const leftPct = (r.start_month_offset / duration) * 100;
            const widthPct = Math.max(0.6, ((r.end_month_offset - r.start_month_offset) / duration) * 100);
            const actualPct = lastActualByItem[r.item_no];
            const plannedToDate = plannedPctForItem(elapsed, r.start_month_offset, r.end_month_offset);
            const behind = actualPct != null && actualPct + 0.05 < plannedToDate;
            return (
              <div key={r.item_no} style={styles.row}>
                <div style={styles.labelCol} title={`${r.item_no} ${r.description}`}>
                  <span style={styles.itemNo}>{r.item_no}</span> {r.description}
                </div>

                <div style={styles.trackCol}>
                  {monthTicks.map((m) => (
                    <div
                      key={m}
                      style={{
                        position: "absolute",
                        left: `${(m / duration) * 100}%`,
                        top: 0,
                        bottom: 0,
                        borderLeft: "1px solid rgba(148,163,184,.10)",
                      }}
                    />
                  ))}
                  <div
                    style={{
                      position: "absolute",
                      left: `${todayLeftPct}%`,
                      top: 0,
                      bottom: 0,
                      borderLeft: "2px dashed #f59e0b",
                    }}
                  />
                  {/* Planned bar */}
                  <div
                    style={{
                      position: "absolute",
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      top: 6,
                      height: 9,
                      borderRadius: 3,
                      background: "rgba(45,212,191,.22)",
                      border: "1px solid rgba(45,212,191,.55)",
                      boxSizing: "border-box",
                    }}
                  />
                  {/* Actual bar */}
                  {actualPct != null && actualPct > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        left: `${leftPct}%`,
                        width: `${(widthPct * Math.min(actualPct, 100)) / 100}%`,
                        top: 19,
                        height: 9,
                        borderRadius: 3,
                        background: behind ? "#f87171" : "#2dd4bf",
                      }}
                    />
                  )}
                </div>

                <div style={{ ...styles.pctCol, color: actualPct == null ? "var(--text-muted)" : behind ? "#f87171" : "var(--teal-400)" }}>
                  {actualPct != null ? `${actualPct.toFixed(0)}%` : "—"}
                </div>
              </div>
            );
          })}
        </div>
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
  legend: { display: "flex", gap: 16, alignItems: "center", fontSize: 11.5, color: "var(--text-secondary)", marginBottom: 12 },
  legendItem: { display: "flex", alignItems: "center", gap: 6 },
  swatch: { display: "inline-block", width: 14, height: 9, borderRadius: 2 },
  emptyNote: {
    fontSize: 12,
    color: "var(--text-secondary)",
    background: "var(--navy-950)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    padding: "8px 12px",
    marginBottom: 12,
  },
  row: { display: "flex", alignItems: "stretch", gap: 10 },
  labelCol: {
    width: 230,
    flexShrink: 0,
    fontSize: 12.5,
    color: "var(--text-primary)",
    paddingTop: 6,
    paddingBottom: 6,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  itemNo: { color: "var(--text-muted)", marginRight: 4 },
  trackCol: { position: "relative", flex: 1, minHeight: 34 },
  pctCol: { width: 44, flexShrink: 0, fontSize: 12, textAlign: "right", paddingTop: 6 },
  msg: { fontSize: 12, color: "var(--text-secondary)" },
};

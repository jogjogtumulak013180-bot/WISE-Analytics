"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

interface ItemScheduleRow {
  item_no: string;
  description: string;
  seq: number;
  amount: number;
  total_amount: number;
  start_date: string;
  duration_months: number;
  start_month_offset: number;
  end_month_offset: number;
}
interface ProgressRow { item_no: string; period: string; actual_pct: number | null }

function monthsElapsed(startDate: string): number {
  const start = new Date(startDate + "T00:00:00");
  const now = new Date();
  const msPerMonth = 30.4375 * 86400000;
  return Math.max(0, (now.getTime() - start.getTime()) / msPerMonth);
}

const fmtNum = (n: number) =>
  n.toLocaleString("en-PH", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export default function ItemProgressTable({ projectId }: { projectId: string }) {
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
        amount: Number(r.amount),
        total_amount: Number(r.total_amount),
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

  if (loading) return <div style={styles.msg}>Loading item breakdown…</div>;
  if (rows.length === 0) return null;

  const elapsed = rows.length > 0 ? monthsElapsed(rows[0].start_date) : 0;

  // Take the latest period's actual_pct per item.
  const lastActualByItem: Record<string, number> = {};
  const lastPeriodByItem: Record<string, string> = {};
  for (const p of progress) {
    if (p.actual_pct == null) continue;
    if (!lastPeriodByItem[p.item_no] || p.period > lastPeriodByItem[p.item_no]) {
      lastPeriodByItem[p.item_no] = p.period;
      lastActualByItem[p.item_no] = p.actual_pct;
    }
  }

  return (
    <div style={styles.card}>
      <div style={styles.cardTitle}>Item-level progress</div>
      <p style={styles.p}>
        Planned % is each item&apos;s expected completion today, based on its
        position in the cost-weighted schedule. Actual % is its latest
        recorded value from the Actual Accomplishment tab.
      </p>
      <div style={{ overflowX: "auto" }}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Item</th>
              <th style={styles.th}>Description</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Weight</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Planned %</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Actual %</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Variance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const weight = r.total_amount > 0 ? (r.amount / r.total_amount) * 100 : 0;
              let plannedPct: number;
              if (elapsed <= r.start_month_offset) plannedPct = 0;
              else if (elapsed >= r.end_month_offset) plannedPct = 100;
              else if (r.end_month_offset > r.start_month_offset) {
                plannedPct =
                  ((elapsed - r.start_month_offset) / (r.end_month_offset - r.start_month_offset)) * 100;
              } else {
                plannedPct = 100;
              }
              const actualPct = lastActualByItem[r.item_no];
              const variance = actualPct != null ? actualPct - plannedPct : null;
              return (
                <tr key={r.item_no}>
                  <td style={styles.td}>{r.item_no}</td>
                  <td style={{ ...styles.td, maxWidth: 280 }}>{r.description}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>{fmtNum(weight)}%</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>{fmtNum(plannedPct)}%</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    {actualPct != null ? `${fmtNum(actualPct)}%` : "—"}
                  </td>
                  <td
                    style={{
                      ...styles.td,
                      textAlign: "right",
                      color: variance == null ? undefined : variance < 0 ? "var(--danger, #f87171)" : "var(--teal-400)",
                    }}
                  >
                    {variance != null ? `${variance > 0 ? "+" : ""}${fmtNum(variance)}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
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
  p: { fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px", lineHeight: 1.5, maxWidth: 620 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 },
  th: {
    textAlign: "left",
    padding: "8px 10px",
    borderBottom: "1px solid var(--border)",
    color: "var(--text-muted)",
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  },
  td: { padding: "7px 10px", borderBottom: "1px solid rgba(148,163,184,.08)" },
  msg: { fontSize: 12, color: "var(--text-secondary)" },
};

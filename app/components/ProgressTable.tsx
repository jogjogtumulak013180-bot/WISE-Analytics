"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { monthsBetween, periodEndDate, plannedPctForItem } from "../lib/scheduleMath";

interface PowItemRow { item_no: string; description: string; amount: number | null; qty: number | null; unit: string | null }
interface ProgressRow { item_no: string; period: string; actual_pct: number | null; actual_cost: number | null }
interface ItemScheduleRow { item_no: string; start_date: string; start_month_offset: number; end_month_offset: number }

function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function monthLabel(period: string) {
  return new Date(period + "T00:00:00").toLocaleString("en", { month: "short", year: "numeric" });
}
const fmtQty = (n: number) => n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ProgressTable({
  projectId,
  refresh,
  readOnly = false,
}: {
  projectId: string;
  refresh: () => void;
  /** View-only mode — hides the input cells and save controls (used for roles without edit rights on this tab). */
  readOnly?: boolean;
}) {
  const [items, setItems] = useState<PowItemRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [itemSchedule, setItemSchedule] = useState<ItemScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [period, setPeriod] = useState(currentMonth());
  const [values, setValues] = useState<Record<string, { pct: string; cost: string }>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const [itemsRes, progressRes, scheduleRes] = await Promise.all([
      supabase.rpc("pm_pow_items", { p_project_id: projectId }),
      supabase.rpc("pm_progress_actuals", { p_project_id: projectId }),
      supabase.rpc("pm_item_schedule", { p_project_id: projectId }),
    ]);
    const itemRows = (itemsRes.data ?? []) as PowItemRow[];
    const progRows = (progressRes.data ?? []) as ProgressRow[];
    const scheduleRows = (scheduleRes.data ?? []) as ItemScheduleRow[];
    setItems(itemRows);
    setProgress(progRows);
    setItemSchedule(scheduleRows);

    // Default the period picker to the most recently reported month, if any.
    if (progRows.length > 0) {
      const latest = [...progRows].sort((a, b) => (a.period < b.period ? 1 : -1))[0];
      setPeriod(latest.period.slice(0, 7));
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Latest recorded value per item, regardless of the period selected above —
  // used as a "last: X%" hint so the user knows where each item stood before.
  const lastKnown = useMemo(() => {
    const map: Record<string, { pct: number | null; period: string }> = {};
    for (const row of progress) {
      const cur = map[row.item_no];
      if (!cur || row.period > cur.period) {
        map[row.item_no] = { pct: row.actual_pct, period: row.period };
      }
    }
    return map;
  }, [progress]);

  // Target Accomplishment: each item's planned quantity as of the selected
  // reporting period, derived from the S-curve/Gantt schedule (same
  // cost-weighted position used in Item-level Progress on the S-Curve tab) —
  // % planned-to-date for that item x its total contract quantity.
  const scheduleByItem = useMemo(() => {
    const map: Record<string, { start: number; end: number }> = {};
    for (const s of itemSchedule) map[s.item_no] = { start: s.start_month_offset, end: s.end_month_offset };
    return map;
  }, [itemSchedule]);

  const elapsedMonths = useMemo(() => {
    const scheduleStart = itemSchedule[0]?.start_date;
    if (!scheduleStart) return null;
    return monthsBetween(scheduleStart, periodEndDate(period));
  }, [itemSchedule, period]);

  function targetAccomplishmentFor(it: PowItemRow): string {
    const sched = scheduleByItem[it.item_no];
    if (!sched || elapsedMonths == null) return "—";
    const plannedPct = plannedPctForItem(elapsedMonths, sched.start, sched.end);
    if (it.qty == null) return `${plannedPct.toFixed(1)}%`;
    const targetQty = (plannedPct / 100) * it.qty;
    return `${fmtQty(targetQty)}${it.unit ? ` ${it.unit}` : ""}`;
  }

  // Whenever the selected period changes, load whatever was already saved for
  // that exact period into the editable cells (blank if nothing saved yet).
  useEffect(() => {
    const periodDate = `${period}-01`;
    const next: Record<string, { pct: string; cost: string }> = {};
    for (const it of items) {
      const exact = progress.find((p) => p.item_no === it.item_no && p.period === periodDate);
      next[it.item_no] = {
        pct: exact?.actual_pct != null ? String(exact.actual_pct) : "",
        cost: exact?.actual_cost != null ? String(exact.actual_cost) : "",
      };
    }
    setValues(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, items, progress]);

  // Actual cost to date defaults to % complete x this item's contract amount
  // (its cost weight) — a reasonable auto-estimate the user can still
  // overwrite by typing directly into the cost cell.
  function autoCostFor(itemNo: string, pctStr: string): string {
    const item = items.find((i) => i.item_no === itemNo);
    const pctNum = Number(pctStr);
    if (!item || item.amount == null || pctStr.trim() === "" || Number.isNaN(pctNum)) return "";
    return ((pctNum / 100) * item.amount).toFixed(2);
  }

  function setCell(itemNo: string, field: "pct" | "cost", val: string) {
    setValues((prev) => {
      if (field === "pct") {
        return { ...prev, [itemNo]: { pct: val, cost: autoCostFor(itemNo, val) } };
      }
      return { ...prev, [itemNo]: { ...prev[itemNo], [field]: val } };
    });
  }

  function prefillFromLastKnown() {
    setValues((prev) => {
      const next = { ...prev };
      for (const it of items) {
        const last = lastKnown[it.item_no];
        if (last?.pct != null) {
          const pctStr = String(last.pct);
          next[it.item_no] = { pct: pctStr, cost: autoCostFor(it.item_no, pctStr) };
        }
      }
      return next;
    });
  }

  async function saveAll() {
    const periodDate = `${period}-01`;
    const toSave = items.filter((it) => (values[it.item_no]?.pct ?? "").trim() !== "");
    if (toSave.length === 0) {
      setMsg("Enter at least one item's actual % complete first.");
      return;
    }
    setSaving(true);
    setMsg(null);

    const results = await Promise.all(
      toSave.map((it) => {
        const v = values[it.item_no];
        return supabase.rpc("upsert_pm_progress", {
          p_project_id: projectId,
          p_item_no: it.item_no,
          p_period: periodDate,
          p_actual_pct: Number(v.pct),
          p_actual_cost: v.cost.trim() !== "" ? Number(v.cost) : null,
        });
      })
    );

    const failed = results.filter((r) => r.error);
    setSaving(false);
    if (failed.length > 0) {
      setMsg(`Saved ${toSave.length - failed.length} of ${toSave.length} — ${failed[0].error?.message}`);
    } else {
      setMsg(`Saved ${toSave.length} item${toSave.length === 1 ? "" : "s"} for ${monthLabel(periodDate)}.`);
    }
    await load();
    refresh();
  }

  const totalWeight = items.reduce((s, it) => s + (it.amount ?? 0), 0);

  if (loading) return <div style={styles.msg}>Loading POW items…</div>;
  if (items.length === 0) {
    return <div style={styles.msg}>Import the POW/BOQ workbook first — items come from there.</div>;
  }

  return (
    <div style={styles.card}>
      <div style={styles.headRow}>
        <div>
          <div style={styles.cardTitle}>Record actual progress</div>
          <p style={styles.p}>
            Enter each item&apos;s cumulative % complete as of the selected
            reporting month — cost to date fills in automatically (% × item
            amount) but you can overwrite it if the actual cost differs, then
            save. Re-saving the same item/period updates it.
          </p>
        </div>
        <div style={styles.headActions}>
          <label style={styles.periodLabel}>
            Period
            <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} style={styles.input} />
          </label>
          {!readOnly && (
            <button type="button" onClick={prefillFromLastKnown} style={styles.ghostBtn}>
              Prefill from last recorded
            </button>
          )}
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Item</th>
              <th style={styles.th}>Description</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Item cost (₱)</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Weight</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Target Accomplishment</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Last recorded</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Actual % complete</th>
              <th style={{ ...styles.th, textAlign: "right" }}>Actual cost to date (₱, auto)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const last = lastKnown[it.item_no];
              const weight = totalWeight > 0 ? (((it.amount ?? 0) / totalWeight) * 100).toFixed(1) : "—";
              const v = values[it.item_no] ?? { pct: "", cost: "" };
              return (
                <tr key={it.item_no}>
                  <td style={styles.td}>{it.item_no}</td>
                  <td style={{ ...styles.td, maxWidth: 260 }}>{it.description}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    {it.amount != null ? it.amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>{weight}%</td>
                  <td style={{ ...styles.td, textAlign: "right", color: "var(--text-muted)" }}>
                    {targetAccomplishmentFor(it)}
                  </td>
                  <td style={{ ...styles.td, textAlign: "right", color: "var(--text-muted)" }}>
                    {last?.pct != null ? `${last.pct}% (${monthLabel(last.period)})` : "—"}
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    {readOnly ? (
                      v.pct !== "" ? `${v.pct}%` : "—"
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={v.pct}
                        onChange={(e) => setCell(it.item_no, "pct", e.target.value)}
                        style={styles.cellInput}
                      />
                    )}
                  </td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    {readOnly ? (
                      v.cost !== "" ? Number(v.cost).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"
                    ) : (
                      <input
                        type="number"
                        min={0}
                        value={v.cost}
                        onChange={(e) => setCell(it.item_no, "cost", e.target.value)}
                        style={styles.cellInput}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!readOnly && (
        <div style={styles.footRow}>
          <button onClick={saveAll} disabled={saving} style={styles.button}>
            {saving ? "Saving…" : `Save changes for ${monthLabel(period + "-01")}`}
          </button>
          {msg && <div style={styles.msg}>{msg}</div>}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  },
  headRow: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 14 },
  headActions: { display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" },
  cardTitle: { fontSize: 13, fontWeight: 700, marginBottom: 8 },
  p: { fontSize: 12, color: "var(--text-secondary)", margin: 0, lineHeight: 1.5, maxWidth: 460 },
  periodLabel: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--text-muted)" },
  input: {
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "7px 10px",
    fontSize: 13,
    fontWeight: 400,
  },
  ghostBtn: {
    background: "transparent",
    color: "var(--teal-400)",
    border: "1px solid var(--teal-500)",
    borderRadius: 6,
    padding: "7px 12px",
    fontSize: 11.5,
    fontWeight: 700,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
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
  td: { padding: "7px 10px", borderBottom: "1px solid rgba(148,163,184,.08)", verticalAlign: "middle" },
  cellInput: {
    width: 90,
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "6px 8px",
    fontSize: 12.5,
    textAlign: "right",
  },
  footRow: { display: "flex", alignItems: "center", gap: 14, marginTop: 14 },
  button: {
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 8,
    padding: "9px 18px",
    fontWeight: 700,
    fontSize: 12.5,
    cursor: "pointer",
  },
  msg: { fontSize: 12, color: "var(--text-secondary)" },
};

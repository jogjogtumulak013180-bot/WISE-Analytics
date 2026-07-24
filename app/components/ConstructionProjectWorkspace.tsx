"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { DashboardSections, type Payload } from "./AnalyticsPanel";

interface PowItemOpt { item_no: string; description: string }
interface ScheduleRow { start_date: string; duration_months: number }

const TABS = [
  { key: "accomplishment", label: "Actual Accomplishment" },
  { key: "scurve", label: "S-Curve" },
  { key: "vo", label: "Variation Orders" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function ConstructionProjectWorkspace({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<TabKey>("accomplishment");
  const [refreshTick, setRefreshTick] = useState(0);
  const refresh = () => setRefreshTick((n) => n + 1);

  return (
    <div>
      <div style={styles.tabBar}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{ ...styles.tab, ...(tab === t.key ? styles.tabActive : {}) }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "accomplishment" && <AccomplishmentTab projectId={projectId} refresh={refresh} />}
      {tab === "scurve" && (
        <DashboardTab
          projectId={projectId}
          group="schedule-cost-control"
          item="schedule-gantt-scurve"
          refreshTick={refreshTick}
        />
      )}
      {tab === "vo" && (
        <DashboardTab
          projectId={projectId}
          group="project-delivery"
          item="variation-orders"
          refreshTick={refreshTick}
        />
      )}
    </div>
  );
}

function DashboardTab({
  projectId,
  group,
  item,
  refreshTick,
}: {
  projectId: string;
  group: string;
  item: string;
  refreshTick: number;
}) {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/analytics?pillar=construction&group=${group}&item=${item}&project=${projectId}`)
      .then((r) => r.json())
      .then((j) => setPayload(j as Payload))
      .catch((e) => setPayload({ kpis: [], error: String(e) }))
      .finally(() => setLoading(false));
  }, [projectId, group, item, refreshTick]);

  return <DashboardSections payload={payload} loading={loading} />;
}

function AccomplishmentTab({ projectId, refresh }: { projectId: string; refresh: () => void }) {
  const [items, setItems] = useState<PowItemOpt[]>([]);
  const [schedule, setSchedule] = useState<ScheduleRow | null>(null);

  const [startDate, setStartDate] = useState("");
  const [duration, setDuration] = useState("5");
  const [scheduleMsg, setScheduleMsg] = useState<string | null>(null);
  const [scheduleBusy, setScheduleBusy] = useState(false);

  const [itemNo, setItemNo] = useState("");
  const [period, setPeriod] = useState("");
  const [actualPct, setActualPct] = useState("");
  const [actualCost, setActualCost] = useState("");
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [progressBusy, setProgressBusy] = useState(false);

  const [logVo, setLogVo] = useState(false);
  const [voNo, setVoNo] = useState("");
  const [voDate, setVoDate] = useState("");
  const [voDesc, setVoDesc] = useState("");
  const [voAmount, setVoAmount] = useState("");
  const [voTimeExt, setVoTimeExt] = useState("");

  useEffect(() => {
    supabase
      .rpc("pm_pow_items", { p_project_id: projectId })
      .then(({ data }) => {
        const opts = (data ?? []) as PowItemOpt[];
        setItems(opts);
        setItemNo((prev) => prev || opts[0]?.item_no || "");
      });
    supabase
      .rpc("pm_schedule", { p_project_id: projectId })
      .then(({ data }) => {
        const rows = (data ?? []) as ScheduleRow[];
        if (rows[0]) {
          setSchedule(rows[0]);
          setStartDate(rows[0].start_date);
          setDuration(String(rows[0].duration_months));
        } else {
          setSchedule(null);
        }
      });
  }, [projectId]);

  async function saveSchedule() {
    if (!startDate || !duration) return;
    setScheduleBusy(true);
    setScheduleMsg(null);
    const { error } = await supabase.rpc("set_pm_schedule", {
      p_project_id: projectId,
      p_start_date: startDate,
      p_duration_months: Number(duration),
    });
    setScheduleBusy(false);
    if (error) {
      setScheduleMsg(`Error: ${error.message}`);
    } else {
      setScheduleMsg("Saved. The planned S-curve is derived from the POW using this start date and duration.");
      setSchedule({ start_date: startDate, duration_months: Number(duration) });
      refresh();
    }
  }

  async function saveProgress() {
    if (!itemNo || !period) return;
    setProgressBusy(true);
    setProgressMsg(null);

    const { error } = await supabase.rpc("upsert_pm_progress", {
      p_project_id: projectId,
      p_item_no: itemNo,
      p_period: `${period}-01`,
      p_actual_pct: actualPct ? Number(actualPct) : null,
      p_actual_cost: actualCost ? Number(actualCost) : null,
    });

    if (error) {
      setProgressBusy(false);
      setProgressMsg(`Error: ${error.message}`);
      return;
    }

    if (logVo && voNo && voDate && voAmount) {
      const { error: voError } = await supabase.rpc("upsert_pm_variation_order", {
        p_project_id: projectId,
        p_vo_no: voNo,
        p_vo_date: voDate,
        p_description: voDesc || null,
        p_amount: Number(voAmount),
        p_time_extension_days: voTimeExt ? Number(voTimeExt) : 0,
        p_status: "approved",
      });
      if (voError) {
        setProgressBusy(false);
        setProgressMsg(`Progress saved, but VO failed: ${voError.message}`);
        return;
      }
    }

    setProgressBusy(false);
    setProgressMsg(logVo && voNo ? "Saved — progress and variation order both recorded." : "Saved.");
    setActualPct("");
    setActualCost("");
    if (logVo) {
      setVoNo("");
      setVoDate("");
      setVoDesc("");
      setVoAmount("");
      setVoTimeExt("");
    }
    refresh();
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 18 }}>
      <div style={styles.card}>
        <div style={styles.cardTitle}>Schedule baseline</div>
        <p style={styles.p}>
          Set once (or update if the contract duration changes). The planned
          S-curve is derived entirely from the POW&apos;s cost-weighted item
          sequence — no other input needed.
        </p>
        <div style={styles.row}>
          <label style={styles.label}>
            Start date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} style={styles.input} />
          </label>
          <label style={styles.label}>
            Duration (months)
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              style={styles.input}
            />
          </label>
        </div>
        <button onClick={saveSchedule} disabled={scheduleBusy || !startDate} style={styles.button}>
          {schedule ? "Update schedule" : "Set schedule"}
        </button>
        {scheduleMsg && <div style={styles.msg}>{scheduleMsg}</div>}
      </div>

      <div style={styles.card}>
        <div style={styles.cardTitle}>Record actual progress</div>
        <p style={styles.p}>
          Enter this item&apos;s cumulative % complete (and cost to date,
          optional) as of a reporting month. Re-enter the same item/period to
          update it. Optionally log a variation order alongside this entry.
        </p>
        {items.length === 0 ? (
          <div style={styles.msg}>Import the POW/BOQ workbook first — items come from there.</div>
        ) : (
          <>
            <div style={styles.row}>
              <label style={styles.label}>
                Item
                <select value={itemNo} onChange={(e) => setItemNo(e.target.value)} style={styles.input}>
                  {items.map((i) => (
                    <option key={i.item_no} value={i.item_no}>
                      {i.item_no} — {i.description.slice(0, 30)}
                    </option>
                  ))}
                </select>
              </label>
              <label style={styles.label}>
                Period (month)
                <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} style={styles.input} />
              </label>
            </div>
            <div style={styles.row}>
              <label style={styles.label}>
                Actual % complete (cumulative)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={actualPct}
                  onChange={(e) => setActualPct(e.target.value)}
                  style={styles.input}
                />
              </label>
              <label style={styles.label}>
                Actual cost to date (₱, optional)
                <input
                  type="number"
                  min={0}
                  value={actualCost}
                  onChange={(e) => setActualCost(e.target.value)}
                  style={styles.input}
                />
              </label>
            </div>

            <label style={{ ...styles.label, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <input type="checkbox" checked={logVo} onChange={(e) => setLogVo(e.target.checked)} />
              Also log a variation order with this entry
            </label>

            {logVo && (
              <>
                <div style={styles.row}>
                  <label style={styles.label}>
                    VO No.
                    <input value={voNo} onChange={(e) => setVoNo(e.target.value)} style={styles.input} />
                  </label>
                  <label style={styles.label}>
                    VO date
                    <input type="date" value={voDate} onChange={(e) => setVoDate(e.target.value)} style={styles.input} />
                  </label>
                </div>
                <div style={styles.row}>
                  <label style={styles.label}>
                    Amount (₱)
                    <input
                      type="number"
                      value={voAmount}
                      onChange={(e) => setVoAmount(e.target.value)}
                      style={styles.input}
                    />
                  </label>
                  <label style={styles.label}>
                    Time extension (days)
                    <input
                      type="number"
                      value={voTimeExt}
                      onChange={(e) => setVoTimeExt(e.target.value)}
                      style={styles.input}
                    />
                  </label>
                </div>
                <label style={{ ...styles.label, marginBottom: 10 }}>
                  Description
                  <input value={voDesc} onChange={(e) => setVoDesc(e.target.value)} style={styles.input} />
                </label>
              </>
            )}

            <button onClick={saveProgress} disabled={progressBusy || !period} style={styles.button}>
              Save entry
            </button>
            {progressMsg && <div style={styles.msg}>{progressMsg}</div>}
          </>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  tabBar: { display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid var(--border)" },
  tab: {
    background: "transparent",
    border: "none",
    borderBottom: "2px solid transparent",
    color: "var(--text-secondary)",
    padding: "10px 16px",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  tabActive: {
    color: "var(--teal-400)",
    borderBottom: "2px solid var(--teal-400)",
  },
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  },
  cardTitle: { fontSize: 13, fontWeight: 700, marginBottom: 8 },
  p: { fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px", lineHeight: 1.5 },
  row: { display: "flex", gap: 12, marginBottom: 10 },
  label: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--text-muted)", flex: 1 },
  input: {
    background: "var(--navy-950)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    padding: "7px 10px",
    fontSize: 13,
    fontWeight: 400,
  },
  button: {
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))",
    color: "var(--navy-950)",
    border: "none",
    borderRadius: 8,
    padding: "8px 16px",
    fontWeight: 700,
    fontSize: 12.5,
    cursor: "pointer",
  },
  msg: { marginTop: 10, fontSize: 12, color: "var(--text-secondary)" },
};

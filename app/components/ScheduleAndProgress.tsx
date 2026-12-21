"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import ProgressTable from "./ProgressTable";

interface ScheduleRow { start_date: string; duration_months: number }

export default function ScheduleAndProgress({
  projectId,
  refresh,
}: {
  projectId: string;
  refresh: () => void;
}) {
  const [schedule, setSchedule] = useState<ScheduleRow | null>(null);

  const [startDate, setStartDate] = useState("");
  const [duration, setDuration] = useState("5");
  const [scheduleMsg, setScheduleMsg] = useState<string | null>(null);
  const [scheduleBusy, setScheduleBusy] = useState(false);

  useEffect(() => {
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 18 }}>
      <div style={styles.card}>
        <div style={styles.cardTitle}>Schedule baseline</div>
        <p style={styles.p}>
          Set once (or update if the contract duration changes). The planned
          S-curve is derived entirely from the POW's cost-weighted item sequence
          — no other input needed.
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

      <ProgressTable projectId={projectId} refresh={refresh} />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
    maxWidth: 520,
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

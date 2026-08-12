"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthGate";
import { visibleTabsForRole, canEditTab, type ConstructionTabKey } from "../lib/constructionAccess";
import ProgressTable from "./ProgressTable";
import ItemProgressTable from "./ItemProgressTable";
import GanttChart from "./GanttChart";
import ProgressBilling from "./ProgressBilling";
import ProjectSummary from "./ProjectSummary";
import DashboardTab from "./DashboardTab";

interface ScheduleRow { start_date: string; duration_months: number }

const TABS: { key: ConstructionTabKey; label: string }[] = [
  { key: "summary", label: "Project Summary" },
  { key: "contract", label: "Project Contract Information" },
  { key: "accomplishment", label: "Actual Accomplishment" },
  { key: "vo", label: "Variation Orders" },
  { key: "scurve", label: "S-Curve" },
  { key: "billing", label: "Project Billing" },
];
type TabKey = ConstructionTabKey;

export default function ConstructionProjectWorkspace({ projectId }: { projectId: string }) {
  const { role } = useAuth();
  const allowed = visibleTabsForRole(role);
  const visibleTabDefs = TABS.filter((t) => allowed.includes(t.key));

  const [tab, setTab] = useState<TabKey>("summary");
  const [refreshTick, setRefreshTick] = useState(0);
  const refresh = () => setRefreshTick((n) => n + 1);

  // Defensive: if the active tab ever isn't one this role can see (e.g. a
  // role change mid-session), fall back to the first tab it's allowed to
  // view rather than rendering nothing.
  const activeTab = allowed.includes(tab) ? tab : visibleTabDefs[0]?.key ?? "summary";

  return (
    <div>
      <div style={styles.tabBar}>
        {visibleTabDefs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{ ...styles.tab, ...(activeTab === t.key ? styles.tabActive : {}) }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "summary" && <ProjectSummary projectId={projectId} />}

      {activeTab === "contract" && (
        <ContractInfoTab
          projectId={projectId}
          refresh={refresh}
          refreshTick={refreshTick}
          canEdit={canEditTab(role, "contract")}
        />
      )}

      {activeTab === "accomplishment" && (
        <AccomplishmentTab projectId={projectId} refresh={refresh} canEdit={canEditTab(role, "accomplishment")} />
      )}

      {activeTab === "vo" && (
        <VoTab projectId={projectId} refresh={refresh} refreshTick={refreshTick} canEdit={canEditTab(role, "vo")} />
      )}

      {activeTab === "scurve" && (
        <>
          <DashboardTab
            projectId={projectId}
            group="schedule-cost-control"
            item="schedule-gantt-scurve"
            refreshTick={refreshTick}
          />
          <GanttChart key={refreshTick} projectId={projectId} />
          <ItemProgressTable key={refreshTick} projectId={projectId} />
        </>
      )}

      {activeTab === "billing" && <ProgressBilling projectId={projectId} />}
    </div>
  );
}

function AccomplishmentTab({
  projectId,
  refresh,
  canEdit,
}: {
  projectId: string;
  refresh: () => void;
  canEdit: boolean;
}) {
  return (
    <div style={{ marginBottom: 18 }}>
      <ProgressTable projectId={projectId} refresh={refresh} readOnly={!canEdit} />
    </div>
  );
}

function ContractInfoTab({
  projectId,
  refresh,
  refreshTick,
  canEdit,
}: {
  projectId: string;
  refresh: () => void;
  refreshTick: number;
  canEdit: boolean;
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
      setScheduleMsg("Saved. The planned S-curve and Gantt chart are derived from the POW using this start date and duration.");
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
          S-curve and Gantt chart are derived entirely from the POW&apos;s
          cost-weighted item sequence — no other input needed.
        </p>
        {canEdit ? (
          <>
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
          </>
        ) : schedule ? (
          <div style={styles.row}>
            <div style={{ flex: 1 }}>
              <div style={styles.readLabel}>Start date</div>
              <div style={styles.readValue}>{schedule.start_date}</div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={styles.readLabel}>Duration</div>
              <div style={styles.readValue}>{schedule.duration_months} months</div>
            </div>
          </div>
        ) : (
          <div style={styles.msg}>No schedule baseline set yet.</div>
        )}
      </div>

      <div>
        <div style={styles.scurveTitle}>Contract summary</div>
        <DashboardTab
          projectId={projectId}
          group="project-delivery"
          item="contract-management"
          refreshTick={refreshTick}
        />
      </div>
    </div>
  );
}

function VoTab({
  projectId,
  refresh,
  refreshTick,
  canEdit,
}: {
  projectId: string;
  refresh: () => void;
  refreshTick: number;
  canEdit: boolean;
}) {
  const [logVo, setLogVo] = useState(false);
  const [voNo, setVoNo] = useState("");
  const [voDate, setVoDate] = useState("");
  const [voDesc, setVoDesc] = useState("");
  const [voAmount, setVoAmount] = useState("");
  const [voTimeExt, setVoTimeExt] = useState("");
  const [voMsg, setVoMsg] = useState<string | null>(null);
  const [voBusy, setVoBusy] = useState(false);

  async function saveVo() {
    if (!voNo || !voDate || !voAmount) return;
    setVoBusy(true);
    setVoMsg(null);
    const { error } = await supabase.rpc("upsert_pm_variation_order", {
      p_project_id: projectId,
      p_vo_no: voNo,
      p_vo_date: voDate,
      p_description: voDesc || null,
      p_amount: Number(voAmount),
      p_time_extension_days: voTimeExt ? Number(voTimeExt) : 0,
      p_status: "approved",
    });
    setVoBusy(false);
    if (error) {
      setVoMsg(`Error: ${error.message}`);
      return;
    }
    setVoMsg("Variation order saved.");
    setVoNo("");
    setVoDate("");
    setVoDesc("");
    setVoAmount("");
    setVoTimeExt("");
    setLogVo(false);
    refresh();
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 18 }}>
      {canEdit && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>Variation order</div>
          <p style={styles.p}>
            Log a new variation order — it will show up in the table below.
          </p>
          <label style={{ ...styles.label, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <input type="checkbox" checked={logVo} onChange={(e) => setLogVo(e.target.checked)} />
            Log a new variation order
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
                  <input type="number" value={voAmount} onChange={(e) => setVoAmount(e.target.value)} style={styles.input} />
                </label>
                <label style={styles.label}>
                  Time extension (days)
                  <input type="number" value={voTimeExt} onChange={(e) => setVoTimeExt(e.target.value)} style={styles.input} />
                </label>
              </div>
              <label style={{ ...styles.label, marginBottom: 10 }}>
                Description
                <input value={voDesc} onChange={(e) => setVoDesc(e.target.value)} style={styles.input} />
              </label>
              <button onClick={saveVo} disabled={voBusy || !voNo || !voDate || !voAmount} style={styles.button}>
                {voBusy ? "Saving…" : "Save variation order"}
              </button>
            </>
          )}
          {voMsg && <div style={styles.msg}>{voMsg}</div>}
        </div>
      )}

      <DashboardTab
        projectId={projectId}
        group="project-delivery"
        item="variation-orders"
        refreshTick={refreshTick}
      />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  tabBar: { display: "flex", gap: 4, marginBottom: 20, borderBottom: "1px solid var(--border)", flexWrap: "wrap" },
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
  readLabel: { fontSize: 11, fontWeight: 700, color: "var(--text-muted)", marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 },
  readValue: { fontSize: 13.5, color: "var(--text-primary)" },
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
  scurveTitle: { fontSize: 13, fontWeight: 700, marginBottom: 10, color: "var(--text-primary)" },
};

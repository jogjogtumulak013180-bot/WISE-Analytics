"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import ProjectSCurve from "./ProjectSCurve";

interface ProjectKpis {
  project_id: string;
  start_date: string;
  duration_months: number;
  planned_end_date: string;
  original_contract_amount: number;
  revised_contract_amount: number | null;
  as_of_period: string | null;
  planned_cum_pct: number | null;
  actual_cum_pct: number | null;
  pct_variance: number | null;
  spi: number | null;
  cpi: number | null;
  sv: number | null;
  cv: number | null;
}

interface SCurvePoint {
  period: string;
  planned_cum_pct: number | null;
  actual_cum_pct: number | null;
}

interface SummaryProgress {
  period: string;
  plannedPct: number | null;
  actualPct: number | null;
}

interface SummaryContent {
  observedCondition: string;
  typicalRootCause: string;
  effectsIfUnaddressed: string;
}

const peso = (n: number) =>
  `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Rule-based diagnosis from combined schedule + cost variance — recomputed
// live from current data every time this tab is opened, no stored history.
function buildSummary(params: {
  pctVariance: number | null;
  actualPct: number | null;
  plannedPct: number | null;
  cpi: number | null;
  cv: number | null;
}): SummaryContent {
  const { pctVariance, actualPct, plannedPct, cpi, cv } = params;

  if (pctVariance == null || actualPct == null || plannedPct == null) {
    const msg =
      "No progress has been recorded yet for this project. Record at least one month of actual accomplishment (Actual Accomplishment tab) to generate this assessment.";
    return { observedCondition: msg, typicalRootCause: msg, effectsIfUnaddressed: msg };
  }

  const gap = Math.abs(pctVariance);
  const behind = pctVariance < -3;
  const ahead = pctVariance > 3;
  const severeSchedule = gap >= 10;

  const overBudget = cpi != null && cpi < 0.97;
  const underBudget = cpi != null && cpi >= 1.03;
  const severeCost = cpi != null && cpi < 0.9;

  let observedCondition = `As of the latest recorded period, the project is ${actualPct.toFixed(
    1
  )}% complete against a planned ${plannedPct.toFixed(1)}%`;
  if (behind) {
    observedCondition += `, running ${gap.toFixed(1)} points behind the cost-weighted schedule${
      severeSchedule ? " — a significant slippage" : ""
    }.`;
  } else if (ahead) {
    observedCondition += `, running ${gap.toFixed(1)} points ahead of the cost-weighted schedule.`;
  } else {
    observedCondition += `, tracking close to the cost-weighted schedule.`;
  }
  if (cpi != null) {
    if (overBudget) {
      observedCondition += ` Cost performance index is ${cpi.toFixed(
        2
      )} — work completed so far is costing more than budgeted${
        cv != null ? ` (${peso(Math.abs(cv))} over plan)` : ""
      }.`;
    } else if (underBudget) {
      observedCondition += ` Cost performance index is ${cpi.toFixed(
        2
      )} — work completed so far is costing less than budgeted.`;
    } else {
      observedCondition += ` Cost performance index is ${cpi.toFixed(2)}, in line with budget.`;
    }
  }

  const causes: string[] = [];
  if (behind) {
    causes.push(
      severeSchedule
        ? "prolonged manpower or equipment shortfalls, weather disruptions, or delayed material deliveries"
        : "minor manpower gaps, weather delays, or slow material mobilization"
    );
  }
  if (overBudget) {
    causes.push(
      severeCost
        ? "significant price escalation, rework, or inefficient resource use"
        : "minor price escalation or inefficient resource use"
    );
  }
  if (ahead) causes.push("effective sequencing and resource planning");
  if (underBudget && !overBudget) causes.push("efficient procurement and resource use");
  const typicalRootCause =
    causes.length > 0
      ? `Likely contributing factors include ${causes.join("; ")}.`
      : "No specific risk drivers identified — performance is tracking close to plan on both schedule and cost.";

  const effects: string[] = [];
  if (behind) {
    effects.push(
      severeSchedule
        ? "missing the contractual completion date, exposure to liquidated damages, and delayed turnover"
        : "compressed float on remaining activities and risk to the planned completion date"
    );
  }
  if (overBudget) {
    effects.push(
      severeCost
        ? "material erosion of project margin and a likely budget overrun requiring a variation order"
        : "gradual margin erosion"
    );
  }
  const effectsIfUnaddressed =
    effects.length > 0
      ? `If left unaddressed, this could result in ${effects.join(", and ")}.`
      : "No corrective action needed at this time — continue monitoring monthly.";

  return { observedCondition, typicalRootCause, effectsIfUnaddressed };
}

export default function ProjectSummary({ projectId }: { projectId: string }) {
  const [kpis, setKpis] = useState<ProjectKpis | null>(null);
  const [progress, setProgress] = useState<SummaryProgress | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      supabase.rpc("pm_project_kpis", { p_project_id: projectId }),
      supabase.rpc("pm_scurve", { p_project_id: projectId }),
    ]).then(([kpiResult, scurveResult]) => {
      if (!active) return;

      const row = ((kpiResult.data ?? [])[0] as ProjectKpis) ?? null;
      const points = (scurveResult.data ?? []) as SCurvePoint[];
      const today = new Date().toISOString().slice(0, 10);
      const currentPoint = [...points]
        .reverse()
        .find((point) => point.period <= today) ?? null;

      setKpis(row);
      setProgress(
        currentPoint
          ? {
              period: currentPoint.period,
              plannedPct:
                currentPoint.planned_cum_pct == null
                  ? null
                  : Number(currentPoint.planned_cum_pct),
              actualPct:
                currentPoint.actual_cum_pct == null
                  ? null
                  : Number(currentPoint.actual_cum_pct),
            }
          : null
      );
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [projectId]);

  const daysRemaining = useMemo(() => {
    if (!kpis?.planned_end_date) return null;
    const end = new Date(kpis.planned_end_date + "T00:00:00");
    const now = new Date();
    return Math.ceil((end.getTime() - now.getTime()) / 86400000);
  }, [kpis]);

  const actualPct =
    progress?.actualPct ??
    (kpis?.actual_cum_pct != null ? Number(kpis.actual_cum_pct) : null);
  const plannedPct =
    progress?.plannedPct ??
    (kpis?.planned_cum_pct != null ? Number(kpis.planned_cum_pct) : null);
  const pctVariance =
    actualPct != null && plannedPct != null
      ? actualPct - plannedPct
      : kpis?.pct_variance != null
        ? Number(kpis.pct_variance)
        : null;
  const cpi = kpis?.cpi != null ? Number(kpis.cpi) : null;
  const cv = kpis?.cv != null ? Number(kpis.cv) : null;

  const summary = useMemo(
    () => buildSummary({ pctVariance, actualPct, plannedPct, cpi, cv }),
    [pctVariance, actualPct, plannedPct, cpi, cv]
  );

  if (loading) return <div style={styles.msg}>Loading project summary…</div>;
  if (!kpis) {
    return (
      <div style={styles.msg}>
        No schedule set for this project yet — set one in the Actual Accomplishment tab first.
      </div>
    );
  }

  const kpiCards: { label: string; value: string; color?: string }[] = [
    { label: "Contract Amount", value: peso(Number(kpis.original_contract_amount)) },
    { label: "% Complete", value: actualPct != null ? `${actualPct.toFixed(1)}%` : "—" },
    {
      label: "Schedule Variance",
      value: pctVariance != null ? `${pctVariance > 0 ? "+" : ""}${pctVariance.toFixed(1)} pts` : "—",
      color: pctVariance == null ? undefined : pctVariance < -3 ? "#f87171" : pctVariance > 3 ? "var(--teal-400)" : undefined,
    },
    {
      label: "Days Remaining",
      value:
        daysRemaining != null
          ? daysRemaining >= 0
            ? `${daysRemaining}d`
            : `${Math.abs(daysRemaining)}d overdue`
          : "—",
      color: daysRemaining != null && daysRemaining < 0 ? "#f87171" : undefined,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, marginBottom: 18 }}>
      <div style={styles.kpiGrid}>
        {kpiCards.map((k) => (
          <div key={k.label} style={styles.kpiCard}>
            <div style={styles.kpiLabel}>{k.label}</div>
            <div style={{ ...styles.kpiValue, ...(k.color ? { color: k.color } : {}) }}>{k.value}</div>
          </div>
        ))}
      </div>

      <div style={styles.summaryGrid}>
        <div style={styles.summaryCard}>
          <div style={styles.summaryTitle}>Observed Condition</div>
          <p style={styles.summaryText}>{summary.observedCondition}</p>
        </div>
        <div style={styles.summaryCard}>
          <div style={styles.summaryTitle}>Typical Root Cause</div>
          <p style={styles.summaryText}>{summary.typicalRootCause}</p>
        </div>
        <div style={styles.summaryCard}>
          <div style={styles.summaryTitle}>Effects If Unaddressed</div>
          <p style={styles.summaryText}>{summary.effectsIfUnaddressed}</p>
        </div>
      </div>

      <div>
        <div style={styles.scurveTitle}>S-Curve</div>
        <ProjectSCurve projectId={projectId} refreshTick={0} />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  msg: { fontSize: 13, color: "var(--text-secondary)" },
  kpiGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
    gap: 14,
  },
  kpiCard: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: "var(--text-muted)",
    marginBottom: 8,
  },
  kpiValue: { fontSize: 24, fontWeight: 800, color: "var(--text-primary)" },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: 14,
  },
  summaryCard: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "16px 18px",
  },
  summaryTitle: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "var(--teal-400)",
    marginBottom: 8,
  },
  summaryText: { fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 },
  scurveTitle: { fontSize: 13, fontWeight: 700, marginBottom: 10, color: "var(--text-primary)" },
};

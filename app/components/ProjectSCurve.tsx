"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { DashboardSections, type Payload } from "./AnalyticsPanel";

interface SCurvePoint {
  period: string;
  planned_cum_pct: number | null;
  actual_cum_pct: number | null;
}

const pct = (value: number | null | undefined) =>
  value == null ? "—" : `${value.toFixed(1)}%`;

const monthLabel = (period: string) =>
  new Date(`${period}T00:00:00`).toLocaleString("en", {
    month: "short",
    year: "2-digit",
  });

export default function ProjectSCurve({
  projectId,
  refreshTick,
}: {
  projectId: string;
  refreshTick: number;
}) {
  const [points, setPoints] = useState<SCurvePoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    async function loadSCurve() {
      const { data, error: rpcError } = await supabase.rpc("pm_scurve", {
        p_project_id: projectId,
      });
      if (!active) return;

      if (rpcError) {
        setError(rpcError.message);
        setPoints([]);
      } else {
        setPoints((data ?? []) as SCurvePoint[]);
      }
      setLoading(false);
    }

    void loadSCurve();
    return () => {
      active = false;
    };
  }, [projectId, refreshTick]);

  const payload = useMemo<Payload>(() => {
    if (error) return { kpis: [], error };
    if (points.length === 0) {
      return { kpis: [], note: "No S-Curve data is available for this schedule." };
    }

    const today = new Date().toISOString().slice(0, 10);
    const current = [...points]
      .reverse()
      .find((point) => point.period <= today) ?? points[0];

    return {
      kpis: [
        { label: "Projected to date", value: pct(current.planned_cum_pct) },
        { label: "Actual accomplishment", value: pct(current.actual_cum_pct) },
        {
          label: "Current variance",
          value: pct((current.actual_cum_pct ?? 0) - (current.planned_cum_pct ?? 0)),
          hint: "actual minus projected",
        },
      ],
      chart: {
        title: "S-Curve — Projected vs. Actual Cumulative Progress (%)",
        kind: "line",
        series: [
          {
            name: "Projected",
            points: points.map((point) => ({
              x: monthLabel(point.period),
              y: point.planned_cum_pct ?? 0,
            })),
          },
          {
            name: "Actual",
            points: points.map((point) => ({
              x: monthLabel(point.period),
              y: point.actual_cum_pct ?? 0,
            })),
          },
        ],
      },
      table: {
        title: "Monthly projected and actual progress",
        columns: ["Period", "Projected %", "Actual %", "Variance"],
        rows: points.map((point) => [
          monthLabel(point.period),
          pct(point.planned_cum_pct),
          pct(point.actual_cum_pct ?? 0),
          pct((point.actual_cum_pct ?? 0) - (point.planned_cum_pct ?? 0)),
        ]),
      },
    };
  }, [error, points]);

  return <DashboardSections payload={payload} loading={loading} />;
}

"use client";

import { useEffect, useState } from "react";
import { DashboardSections, type Payload } from "./AnalyticsPanel";

export default function DashboardTab({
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

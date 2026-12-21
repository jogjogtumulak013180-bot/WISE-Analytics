"use client";

import { useEffect, useState } from "react";
import { DashboardSections, fetchAnalytics, type Payload } from "./AnalyticsPanel";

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
    fetchAnalytics({ pillar: "construction", group, item, projectId })
      .then((j) => setPayload(j))
      .catch((e) => setPayload({ kpis: [], error: String(e) }))
      .finally(() => setLoading(false));
  }, [projectId, group, item, refreshTick]);

  return <DashboardSections payload={payload} loading={loading} />;
}

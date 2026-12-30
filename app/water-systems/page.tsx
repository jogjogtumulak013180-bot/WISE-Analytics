"use client";

import ServiceDashboard from "../components/ServiceDashboard";
import { WATER_OPERATIONS_TOOL_GROUPS } from "../lib/waterSystems";

const OPERATIONS_SERVICE = {
  id: "water-supply" as const,
  title: "Water System Operations",
  href: "/water-systems",
  eyebrow: "WATER SYSTEM OPERATIONS",
  summary: "Network map and operations monitoring. Water figures are shown in CMD.",
  accent: "#22d3ee",
  icon: "\u{1F4A7}",
  pillar: "water-systems" as const,
  roadmap: "Production, consumption, NRW, leaks, reservoirs, sources, and the GIS map are available here.",
};

export default function WaterSystemOperationsDashboard() {
  const tools = WATER_OPERATIONS_TOOL_GROUPS.flatMap((group) =>
    group.items.map((item) => ({
      href: `/water-systems/${group.slug}/${item.slug}`,
      title: item.title,
      group: group.title,
    }))
  );

  return (
    <ServiceDashboard
      service={OPERATIONS_SERVICE}
      tools={tools}
      parentHref="/water-supply"
      parentLabel="Water Supply System"
      emptyHint="No water operations projects are recorded yet. Import an operations workbook to populate the monitoring dashboards."
    />
  );
}

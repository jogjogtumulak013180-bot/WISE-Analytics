"use client";

import ServiceDashboard from "../components/ServiceDashboard";
import { CONSTRUCTION_MANAGEMENT_GROUPS } from "../lib/constructionManagement";
import { findService } from "../lib/services";

export default function WiseAppServiceDashboard() {
  const tools = CONSTRUCTION_MANAGEMENT_GROUPS.flatMap((group) =>
    group.items.map((item) => ({
      href: `/construction/${group.slug}/${item.slug}`,
      title: item.title,
      group: group.title,
    }))
  );

  return (
    <ServiceDashboard
      service={findService("wise-app")}
      tools={tools}
      emptyHint="No WISE App projects are recorded yet. Open a project to use progress, S-curve, billing, and variation orders."
    />
  );
}

"use client";

import ServiceDashboard from "../components/ServiceDashboard";
import { findService } from "../lib/services";

export default function DevPlanningDashboard() {
  return (
    <ServiceDashboard
      service={findService("dev-planning")}
      tools={[]}
      emptyHint="No development planning projects are recorded yet. Site development plan and PUD work will show here when projects exist."
    />
  );
}

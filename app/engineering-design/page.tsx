"use client";

import ServiceDashboard from "../components/ServiceDashboard";
import { findService } from "../lib/services";

export default function EngineeringDesignDashboard() {
  return (
    <ServiceDashboard
      service={findService("engineering-design")}
      tools={[]}
      emptyHint="No engineering design records are stored yet. Structural design, value engineering, and BOQ/DUPA review will appear here when data is available."
    />
  );
}

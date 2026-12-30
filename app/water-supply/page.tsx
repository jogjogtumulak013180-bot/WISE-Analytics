"use client";

import { useEffect, useState } from "react";
import ServiceDashboard from "../components/ServiceDashboard";
import { findService } from "../lib/services";
import { supabase } from "../lib/supabase";

function daysInPeriod(period: string): number {
  const iso = period.length >= 10 ? period.slice(0, 10) : `${period}-01`;
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 30;
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export default function WaterSupplyDashboard() {
  const service = findService("water-supply");
  const [prodCmd, setProdCmd] = useState<string>("—");
  const [consCmd, setConsCmd] = useState<string>("—");
  const [gisCount, setGisCount] = useState<string>("—");

  useEffect(() => {
    Promise.all([
      supabase.from("core_water_production").select("period, volume_cum"),
      supabase.from("core_water_consumption").select("period, volume_cum"),
      supabase.from("wa_gis_features").select("id", { count: "exact", head: true }),
    ]).then(([prod, cons, gis]) => {
      const prodRows = (prod.data ?? []) as { period: string; volume_cum: number }[];
      const consRows = (cons.data ?? []) as { period: string; volume_cum: number }[];
      setProdCmd(avgCmd(prodRows));
      setConsCmd(avgCmd(consRows));
      setGisCount(gis.error ? "—" : String(gis.count ?? 0));
    });
  }, []);

  return (
    <ServiceDashboard
      service={service}
      extraKpis={[
        { label: "Avg. production", value: prodCmd, hint: "CMD" },
        { label: "Avg. consumption", value: consCmd, hint: "CMD" },
        { label: "GIS features", value: gisCount },
      ]}
      emptyHint="No water supply projects are recorded yet. Production and consumption stay blank until operations data is imported."
      tools={[
        { href: "/water-systems", title: "Water System Operations", group: "Operations" },
        { href: "/water-systems/detailed-engineering-design/interactive-gis-map", title: "Interactive GIS Map", group: "Operations" },
        { href: "/water-systems/operations-monitoring/operations-dashboard", title: "Operations Dashboard", group: "Operations" },
        { href: "/water-systems/operations-monitoring/nrw-dashboard", title: "NRW Dashboard", group: "Operations" },
      ]}
    />
  );
}

function avgCmd(rows: { period: string; volume_cum: number }[]): string {
  if (rows.length === 0) return "—";
  const byPeriod = new Map<string, number>();
  for (const row of rows) byPeriod.set(row.period, (byPeriod.get(row.period) ?? 0) + (row.volume_cum ?? 0));
  let volume = 0;
  let days = 0;
  for (const [period, value] of byPeriod) {
    volume += value;
    days += daysInPeriod(period);
  }
  if (days === 0) return "—";
  return `${Math.round(volume / days).toLocaleString("en-PH")} CMD`;
}

import type { CapabilityGroup } from "./waterSystems";
import { WATER_SYSTEM_GROUPS } from "./waterSystems";
import { CONSTRUCTION_MANAGEMENT_GROUPS } from "./constructionManagement";
import { DEV_PLANNING_GROUPS } from "./devPlanning";

export interface PillarDef {
  slug: string;
  title: string;
  basePath: string;
  groups: CapabilityGroup[];
}

export const PILLARS: PillarDef[] = [
  {
    // Display name renamed to "Engineering Design"; slug "construction" and
    // basePath "/construction" are kept so existing Supabase rows
    // (wa_projects.pillar = 'construction', profiles.pillar) and the
    // staging_pm/core_pm RPCs keep working unchanged.
    slug: "construction",
    title: "Engineering Design",
    basePath: "/construction",
    groups: CONSTRUCTION_MANAGEMENT_GROUPS,
  },
  {
    slug: "dev-planning",
    title: "Development Planning",
    basePath: "/dev-planning",
    groups: DEV_PLANNING_GROUPS,
  },
  {
    slug: "water-systems",
    title: "Municipal Water Systems",
    basePath: "/water-systems",
    groups: WATER_SYSTEM_GROUPS,
  },
];

export function findPillar(slug: string): PillarDef | null {
  return PILLARS.find((p) => p.slug === slug) ?? null;
}

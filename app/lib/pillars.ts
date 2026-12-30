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
    // Service title is "WISE App". Slug "construction" and basePath
    // "/construction" stay so existing rows and RPCs keep working.
    slug: "construction",
    title: "WISE App",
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
    title: "Water System Operations",
    basePath: "/water-systems",
    groups: WATER_SYSTEM_GROUPS,
  },
];

export function findPillar(slug: string): PillarDef | null {
  return PILLARS.find((p) => p.slug === slug) ?? null;
}

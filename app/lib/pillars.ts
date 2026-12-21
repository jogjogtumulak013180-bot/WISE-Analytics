import type { CapabilityGroup } from "./waterSystems";
import { WATER_SYSTEM_GROUPS } from "./waterSystems";
import { DEV_PLANNING_GROUPS } from "./devPlanning";

export interface PillarDef {
  slug: string;
  title: string;
  basePath: string;
  groups: CapabilityGroup[];
}

export const PILLARS: PillarDef[] = [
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

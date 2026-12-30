import type { CapabilityGroup } from "./waterSystems";

/** Import routes still resolve these groups. The dashboard no longer lists the
 *  placeholder menus; old item URLs redirect to /dev-planning. */
export const DEV_PLANNING_GROUPS: CapabilityGroup[] = [
  {
    slug: "water-supply-sanitation-master-plan",
    title: "Water supply planning",
    items: [{ slug: "water-supply-master-plan", title: "Water Supply Master Plan" }],
  },
  {
    slug: "thematic-sectoral-plans",
    title: "Site plans",
    items: [{ slug: "site-development-plan", title: "Site Development Plan" }],
  },
  {
    slug: "programming-investment",
    title: "Programming",
    items: [{ slug: "ppa-matrix-builder", title: "Program Matrix" }],
  },
  {
    slug: "pre-feasibility-study",
    title: "Pre-feasibility",
    items: [{ slug: "source-assessment", title: "Source Assessment" }],
  },
  {
    slug: "feasibility-study",
    title: "Feasibility",
    items: [{ slug: "financial-model", title: "Financial Model" }],
  },
];

export function findDevPlanningCapability(groupSlug: string, itemSlug: string) {
  const group = DEV_PLANNING_GROUPS.find((g) => g.slug === groupSlug);
  if (!group) return null;
  const item = group.items.find((i) => i.slug === itemSlug);
  if (!item) return null;
  return { group, item };
}

export const DEV_PLANNING_TOTAL_COUNT = 0;

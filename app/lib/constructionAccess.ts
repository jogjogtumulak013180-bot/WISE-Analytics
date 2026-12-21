/**
 * Per-role view/edit permissions for the Construction project workspace tabs
 * (see components/ConstructionProjectWorkspace.tsx). This is UI-level
 * gating only — it hides tabs/inputs a role shouldn't touch, matching how
 * the rest of the app enforces access today (nothing is checked at the
 * database/RLS level yet, not even for admin). It does not stop a
 * determined user from calling the underlying Supabase RPCs directly.
 *
 * admin and owner are unrestricted by design — they see and can edit every
 * tab, same as before this permission system existed.
 */

import type { UserRole } from "./roles";

export type ConstructionTabKey =
  | "summary"
  | "contract"
  | "accomplishment"
  | "vo"
  | "scurve"
  | "billing";

export const ALL_CONSTRUCTION_TABS: ConstructionTabKey[] = [
  "summary",
  "contract",
  "accomplishment",
  "vo",
  "scurve",
  "billing",
];

interface TabAccess {
  /** Tabs this role can see. "all" = every tab. */
  view: ConstructionTabKey[] | "all";
  /** Tabs this role can input/edit data on (only meaningful for tabs it can also view). "all" = every tab. */
  edit: ConstructionTabKey[] | "all";
}

export const CONSTRUCTION_TAB_ACCESS: Record<UserRole, TabAccess> = {
  admin: { view: "all", edit: "all" },
  owner: { view: "all", edit: "all" },
  // Site Engineer: Project Summary, Actual Accomplishment, S-Curve, Variation
  // Order — can input Actual Accomplishment and Variation Order only.
  site_engineer: {
    view: ["summary", "accomplishment", "scurve", "vo"],
    edit: ["accomplishment", "vo"],
  },
  // Contractor: sees every tab, view-only (no input rights anywhere).
  contractor: { view: "all", edit: [] },
  // Construction Consultant: sees every tab in a project, can input Actual
  // Accomplishment and Variation Order only (not schedule/contract info).
  construction_consultant: {
    view: "all",
    edit: ["accomplishment", "vo"],
  },
};

/** Ordered list of tabs this role is allowed to see. */
export function visibleTabsForRole(role: UserRole): ConstructionTabKey[] {
  const access = CONSTRUCTION_TAB_ACCESS[role];
  if (!access) return ALL_CONSTRUCTION_TABS;
  return access.view === "all" ? ALL_CONSTRUCTION_TABS : access.view;
}

/** Whether this role can input/edit data on the given tab. */
export function canEditTab(role: UserRole, tab: ConstructionTabKey): boolean {
  const access = CONSTRUCTION_TAB_ACCESS[role];
  if (!access) return false;
  return access.edit === "all" || access.edit.includes(tab);
}

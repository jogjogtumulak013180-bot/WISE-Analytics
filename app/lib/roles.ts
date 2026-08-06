/**
 * Canonical registry of every user role in the app, and which service line
 * ("pillar") each one belongs to. A user's role determines their pillar; the
 * Users dashboard lets an admin pick the pillar directly too (see
 * PILLARS_WITH_ROLES / defaultRoleForPillar below), but changing it always
 * resets role to that pillar's default — the DB enforces the pairing via
 * profiles_role_pillar_check, so the two can never drift apart.
 *
 * Admin is the one role that isn't scoped to a pillar — it sees everything.
 * Every other role belongs to exactly one pillar's slug (see lib/pillars.ts
 * for the full pillar list/titles).
 *
 * When another service line gets its own roles (dev-planning, water-systems,
 * etc.), add them here and extend profiles_role_pillar_check in a new
 * migration — this file and the DB constraint should always agree on which
 * roles exist and which pillar they belong to. Until a pillar has at least
 * one role defined here, PILLARS_WITH_ROLES won't include it and the Users
 * dashboard disables picking it.
 */

export type Pillar = "construction" | "dev-planning" | "municipal-intel" | "water-systems" | "event-organizing";

export type UserRole = "admin" | "contractor" | "site_engineer" | "construction_consultant" | "owner";

interface RoleDef {
  label: string;
  /** null = spans every pillar (admin only). */
  pillar: Pillar | null;
}

export const ROLE_DEFINITIONS: Record<UserRole, RoleDef> = {
  admin: { label: "Admin", pillar: null },
  contractor: { label: "Contractor", pillar: "construction" },
  site_engineer: { label: "Site Engineer", pillar: "construction" },
  construction_consultant: { label: "Construction Consultant", pillar: "construction" },
  owner: { label: "Owner", pillar: "construction" },
};

export const ALL_ROLES = Object.keys(ROLE_DEFINITIONS) as UserRole[];

/** Roles an admin can hand out from the Users dashboard, in display order. */
export const ASSIGNABLE_ROLES: UserRole[] = [
  "contractor",
  "site_engineer",
  "construction_consultant",
  "owner",
  "admin",
];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (ALL_ROLES as string[]).includes(value);
}

export function roleLabel(role: string): string {
  return isUserRole(role) ? ROLE_DEFINITIONS[role].label : role;
}

/** The pillar a role is scoped to, or null for admin (all pillars). */
export function rolePillar(role: UserRole): Pillar | null {
  return ROLE_DEFINITIONS[role].pillar;
}

/** Pillars that currently have at least one assignable role — i.e. can actually be picked. */
export const PILLARS_WITH_ROLES: Pillar[] = Array.from(
  new Set(
    ASSIGNABLE_ROLES.map((r) => rolePillar(r)).filter((p): p is Pillar => p !== null)
  )
);

/** The role a user gets by default when an admin assigns them to this pillar. */
export function defaultRoleForPillar(pillar: Pillar): UserRole | null {
  return ASSIGNABLE_ROLES.find((r) => rolePillar(r) === pillar) ?? null;
}

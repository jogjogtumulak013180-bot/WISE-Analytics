import type { Pillar } from "./roles";

export type CoreServiceId =
  | "water-supply"
  | "engineering-design"
  | "dev-planning"
  | "wise-app";

export interface CoreService {
  id: CoreServiceId;
  title: string;
  href: string;
  eyebrow: string;
  summary: string;
  accent: string;
  icon: string;
  /** Pillar slug used for project rows and role scoping. Null = admin only until roles exist. */
  pillar: Pillar | null;
  roadmap: string;
}

export const CORE_SERVICES: CoreService[] = [
  {
    id: "water-supply",
    title: "Water Supply System",
    href: "/water-supply",
    eyebrow: "CORE SERVICE",
    summary: "Water supply planning and operations. Figures are shown in CMD.",
    accent: "#22d3ee",
    icon: "\u{1F4A7}",
    pillar: "water-systems",
    roadmap: "Additional water supply planning tools will be added here. Day-to-day network operations live in Water System Operations.",
  },
  {
    id: "engineering-design",
    title: "Engineering Design",
    href: "/engineering-design",
    eyebrow: "CORE SERVICE",
    summary: "Structural design, value engineering, and BOQ/DUPA review.",
    accent: "#a78bfa",
    icon: "\u{1F4D0}",
    pillar: null,
    roadmap: "Structural design, value engineering, and BOQ/DUPA review tools are next for this service.",
  },
  {
    id: "dev-planning",
    title: "Development Planning",
    href: "/dev-planning",
    eyebrow: "CORE SERVICE",
    summary: "Site development plans and planned unit developments.",
    accent: "#34d399",
    icon: "\u{1F5FA}️",
    pillar: "dev-planning",
    roadmap: "Site development plan and PUD tools are next for this service.",
  },
  {
    id: "wise-app",
    title: "WISE App",
    href: "/construction",
    eyebrow: "CORE SERVICE",
    summary: "Progress, S-curve, billing, variation orders, and related delivery tools.",
    accent: "#f59e0b",
    icon: "\u{1F3D7}️",
    pillar: "construction",
    roadmap: "Progress, S-curve, billing, and variation orders are available from this dashboard.",
  },
];

export function findService(id: CoreServiceId): CoreService {
  return CORE_SERVICES.find((s) => s.id === id)!;
}

/** Paths a pillar-scoped user may open, including nested workspaces. */
export function pathsForPillar(pillar: string | null): string[] {
  if (pillar === "construction") return ["/construction"];
  if (pillar === "water-systems") return ["/water-supply", "/water-systems"];
  if (pillar === "dev-planning") return ["/dev-planning"];
  return [];
}

export function canAccessPath(role: string, pillar: string | null, path: string): boolean {
  if (role === "admin") return true;
  return pathsForPillar(pillar).some((allowed) => path === allowed || path.startsWith(`${allowed}/`));
}

export function homePathForPillar(pillar: string | null): string {
  if (pillar === "construction") return "/construction";
  if (pillar === "water-systems") return "/water-supply";
  if (pillar === "dev-planning") return "/dev-planning";
  return "/";
}

import { createClient } from "@supabase/supabase-js";

// Public anon/publishable key — safe to expose client-side.
// Access is governed by Row Level Security policies on the Supabase project.
// Dedicated Supabase project for WISE Analytics Projects — separate from DPMS.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://wlkqrptrvxpbdufkvxyl.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_luU5GCUxfbB98dQ1cHdv7g_kGL9JgJj";

// Next.js's App Router server fetch cache will silently cache identical
// outbound fetch() calls (including Supabase RPC POSTs) unless told not to —
// this caused dashboards to keep serving stale data after DB updates even on
// routes marked `export const dynamic = "force-dynamic"`. Force every
// Supabase request (client- and server-side) to bypass that cache.
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
  },
});

/**
 * A Supabase client that acts as a specific signed-in user, built from that
 * user's access token. Needed on the server (API routes), where the shared
 * `supabase` client above has no session attached — every pm_ and core_ RPC
 * calls require_authenticated(), which raises 'Not authenticated' when
 * auth.uid() is null. Route handlers take the caller's bearer token and pass
 * a client made here into the analytics modules so the same RLS/auth rules
 * that apply in the browser apply server-side too.
 */
export function createAuthedClient(accessToken: string) {
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Shape shared by the module-level client and per-request authed clients. */
export type SupabaseLike = typeof supabase;

/**
 * Categories still offered on Home: "WISE App" (legacy rows may still store
 * "Construction Management", "Engineering Design", or "Construction
 * Supervision") and "Development Planning" (legacy rows may store "Local
 * Development Planning"). Legacy wa_projects rows may still carry the retired
 * category "Municipal Intelligence"; those rows are kept in the database and
 * rendered with a neutral fallback style, so the category is typed as a plain
 * string.
 */
export type ProjectCategory = string;

/** Retired categories that may still appear on legacy rows (no longer offered). */
export const LEGACY_CATEGORIES: string[] = [
  "Municipal Intelligence",
];

/** Stored category value written by the old "Construction Management" pillar title. */
export const LEGACY_CONSTRUCTION_CATEGORY = "Construction Management";
/** Stored category value written while the pillar was titled "Engineering Design". */
export const LEGACY_ENGINEERING_DESIGN_CATEGORY = "Engineering Design";
export const LEGACY_CONSTRUCTION_SUPERVISION_CATEGORY = "Construction Supervision";
export const WISE_APP_CATEGORY = "WISE App";
export const LEGACY_DEV_PLANNING_CATEGORY = "Local Development Planning";
export const DEV_PLANNING_CATEGORY = "Development Planning";

export type ProjectStatus = "Planning" | "Ongoing" | "On Hold" | "Completed";

export interface WaProject {
  id: string;
  name: string;
  category: ProjectCategory;
  client: string | null;
  location: string | null;
  status: ProjectStatus;
  progress: number;
  start_date: string | null;
  target_end_date: string | null;
  description: string | null;
  notes: string | null;
  pillar: string | null;
  sub_pillar: string | null;
  created_at: string;
  updated_at: string;
}

export const CATEGORIES: ProjectCategory[] = [
  "WISE App",
  "Development Planning",
];

export const STATUSES: ProjectStatus[] = [
  "Planning",
  "Ongoing",
  "On Hold",
  "Completed",
];

// --- GIS feature types (Interactive GIS Designer) ---
export type GisNodeType = "Junction" | "Reservoir" | "Tank" | "Pump";

export interface GisFeature {
  id: string;
  feature_type: "node" | "pipe";
  node_type: GisNodeType | null;
  label: string;
  geometry: any;
  properties: Record<string, any>;
  created_at: string;
}

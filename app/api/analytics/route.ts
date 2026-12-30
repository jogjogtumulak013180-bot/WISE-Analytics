import { NextRequest, NextResponse } from "next/server";
import { createAuthedClient } from "../../lib/supabase";
import { computeWaterOps } from "../../lib/analytics/waterOps";
import { computeConstruction } from "../../lib/analytics/construction";

export const dynamic = "force-dynamic";

/** GET /api/analytics?pillar=water-systems&group=operations-monitoring&item=<slug>&project=<uuid> */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const pillar = q.get("pillar") ?? "";
  const group = q.get("group") ?? "";
  const item = q.get("item") ?? "";
  const project = q.get("project") ?? "";

  if (!project || !item) {
    return NextResponse.json({ error: "project and item are required" }, { status: 400 });
  }

  // Every pm_ and core_ RPC runs require_authenticated(), which raises when
  // auth.uid() is null. The module-level Supabase client has no session on
  // the server, so the caller forwards its access token and we act as that
  // user for this request — otherwise every dashboard silently computes from
  // empty result sets and renders as "no data yet".
  const accessToken = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!accessToken) {
    return NextResponse.json({ kpis: [], error: "Not signed in — reload the page and try again." }, { status: 401 });
  }
  const db = createAuthedClient(accessToken);

  if (pillar === "water-systems" && group === "operations-monitoring") {
    const payload = await computeWaterOps(item, project, db);
    return NextResponse.json(payload);
  }

  // Construction Supervision (internal pillar slug "construction").
  if (pillar === "construction") {
    const payload = await computeConstruction(item, project, db);
    return NextResponse.json(payload);
  }

  return NextResponse.json({
    kpis: [],
    note: "Analytics for this sub-pillar arrive in a later phase.",
  });
}

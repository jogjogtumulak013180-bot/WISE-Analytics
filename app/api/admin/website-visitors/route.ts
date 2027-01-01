import { NextRequest, NextResponse } from "next/server";
import { AdminAuthError, requireAdmin } from "../../../lib/adminAuth";

export const dynamic = "force-dynamic";

const COUNT_URL = "https://api.vercel.com/v1/query/web-analytics/visits/count";
const AGGREGATE_URL = "https://api.vercel.com/v1/query/web-analytics/visits/aggregate";
const CACHE_MS = 5 * 60 * 1000;

interface Metric {
  pageviews: number;
  visitors: number;
}

interface DayPoint extends Metric {
  day: string;
}

interface Ranked extends Metric {
  label: string;
}

interface VisitorPayload {
  configured: boolean;
  error?: string;
  today?: Metric;
  last7?: Metric;
  last30?: Metric;
  daily?: DayPoint[];
  pages?: Ranked[];
  referrers?: Ranked[];
}

let cache: { expires: number; payload: VisitorPayload } | null = null;

function manilaDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function shiftManilaDate(isoDate: string, days: number): string {
  const start = new Date(`${isoDate}T00:00:00+08:00`);
  start.setUTCDate(start.getUTCDate() + days);
  return manilaDate(start);
}

function manilaStart(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00+08:00`).toISOString();
}

function asMetric(value: unknown): Metric {
  const row = (value ?? {}) as { pageviews?: unknown; visitors?: unknown };
  return {
    pageviews: Number(row.pageviews) || 0,
    visitors: Number(row.visitors) || 0,
  };
}

async function vercelGet(url: string, params: Record<string, string>, token: string) {
  const query = new URLSearchParams(params);
  const res = await fetch(`${url}?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Visitor analytics request failed (${res.status})`);
  }
  return res.json() as Promise<{ data?: unknown }>;
}

async function loadVisitors(): Promise<VisitorPayload> {
  const token = process.env.VERCEL_ANALYTICS_TOKEN?.trim();
  const teamId = process.env.VERCEL_TEAM_ID?.trim() || "team_R8ORixPVlGlLGajWtY4COA6c";
  const projectId = process.env.VERCEL_ANALYTICS_PROJECT_ID?.trim() || "prj_i3czca4Pqg6iHR6dq8UwtdQmhva4";

  if (!token) return { configured: false };

  if (cache && cache.expires > Date.now()) return cache.payload;

  const today = manilaDate();
  const until = new Date().toISOString();
  const ranges = {
    today: manilaStart(today),
    last7: manilaStart(shiftManilaDate(today, -6)),
    last30: manilaStart(shiftManilaDate(today, -29)),
  };

  const base = { projectId, teamId, until };

  try {
    const [todayCount, weekCount, monthCount, daily, pages, referrers] = await Promise.all([
      vercelGet(COUNT_URL, { ...base, since: ranges.today }, token),
      vercelGet(COUNT_URL, { ...base, since: ranges.last7 }, token),
      vercelGet(COUNT_URL, { ...base, since: ranges.last30 }, token),
      vercelGet(AGGREGATE_URL, { ...base, since: ranges.last30, by: "day", limit: "31" }, token),
      vercelGet(AGGREGATE_URL, { ...base, since: ranges.last30, by: "requestPath", limit: "5" }, token),
      vercelGet(AGGREGATE_URL, { ...base, since: ranges.last30, by: "referrerHostname", limit: "5" }, token),
    ]);

    const dailyRows = Array.isArray(daily.data) ? daily.data : [];
    const pageRows = Array.isArray(pages.data) ? pages.data : [];
    const referrerRows = Array.isArray(referrers.data) ? referrers.data : [];

    const payload: VisitorPayload = {
      configured: true,
      today: asMetric(todayCount.data),
      last7: asMetric(weekCount.data),
      last30: asMetric(monthCount.data),
      daily: dailyRows.map((row) => {
        const item = row as { timestamp?: string };
        return {
          day: item.timestamp ? manilaDate(new Date(item.timestamp)) : "",
          ...asMetric(row),
        };
      }),
      pages: pageRows.map((row) => ({
        label: String((row as { requestPath?: string }).requestPath || "(unknown)"),
        ...asMetric(row),
      })),
      referrers: referrerRows.map((row) => ({
        label: String((row as { referrerHostname?: string }).referrerHostname || "(direct)"),
        ...asMetric(row),
      })),
    };

    cache = { expires: Date.now() + CACHE_MS, payload };
    return payload;
  } catch {
    return { configured: true, error: "Visitor analytics could not be loaded right now." };
  }
}

export async function GET(req: NextRequest) {
  try {
    await requireAdmin(req);
  } catch (e) {
    const status = e instanceof AdminAuthError ? e.status : 401;
    const message = e instanceof AdminAuthError ? e.message : "Unauthorized";
    return NextResponse.json({ error: message }, { status });
  }

  const payload = await loadVisitors();
  return NextResponse.json(payload);
}

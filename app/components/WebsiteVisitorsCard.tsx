"use client";

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

interface Metric {
  pageviews: number;
  visitors: number;
}

interface VisitorPayload {
  configured: boolean;
  error?: string;
  today?: Metric;
  last7?: Metric;
  last30?: Metric;
  daily?: { day: string; pageviews: number; visitors: number }[];
  pages?: { label: string; pageviews: number; visitors: number }[];
  referrers?: { label: string; pageviews: number; visitors: number }[];
}

export default function WebsiteVisitorsCard() {
  const [data, setData] = useState<VisitorPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        if (!cancelled) {
          setData({ configured: true, error: "Sign in again to load visitor analytics." });
          setLoading(false);
        }
        return;
      }
      try {
        const res = await fetch("/api/admin/website-visitors", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = (await res.json()) as VisitorPayload & { error?: string };
        if (!cancelled) {
          if (!res.ok) setData({ configured: true, error: json.error || "Visitor analytics could not be loaded." });
          else setData(json);
        }
      } catch {
        if (!cancelled) setData({ configured: true, error: "Visitor analytics could not be loaded right now." });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const maxViews = Math.max(1, ...(data?.daily ?? []).map((d) => d.pageviews));

  return (
    <section style={styles.card}>
      <div style={styles.eyebrow}>WISEANALYTICSPH.COM</div>
      <h2 style={styles.title}>Website visitors</h2>

      {loading && <div style={styles.muted}>Loading visitor analytics…</div>}

      {!loading && data && !data.configured && (
        <div style={styles.empty}>
          <div style={styles.emptyTitle}>Connect visitor analytics</div>
          <div style={styles.muted}>
            Add the Vercel analytics token on the WISE App project to show live visits for the public website.
          </div>
        </div>
      )}

      {!loading && data?.configured && data.error && <div style={styles.muted}>{data.error}</div>}

      {!loading && data?.configured && !data.error && (
        <>
          <div style={styles.metrics}>
            <MetricBlock label="Today" metric={data.today} />
            <MetricBlock label="Last 7 days" metric={data.last7} />
            <MetricBlock label="Last 30 days" metric={data.last30} />
          </div>

          <div style={styles.chartLabel}>Daily page views · last 30 days · Asia/Manila</div>
          <div style={styles.chart}>
            {(data.daily ?? []).map((point) => (
              <div key={point.day} style={styles.barWrap} title={`${point.day}: ${point.pageviews} views`}>
                <div style={{ ...styles.bar, height: `${Math.max(4, (point.pageviews / maxViews) * 72)}px` }} />
              </div>
            ))}
          </div>

          <div style={styles.lists}>
            <RankList title="Top pages" rows={data.pages ?? []} />
            <RankList title="Top referrers" rows={data.referrers ?? []} />
          </div>
        </>
      )}
    </section>
  );
}

function MetricBlock({ label, metric }: { label: string; metric?: Metric }) {
  return (
    <div style={styles.metric}>
      <div style={styles.metricLabel}>{label}</div>
      <div style={styles.metricValue}>{metric?.pageviews ?? 0}</div>
      <div style={styles.muted}>page views</div>
      <div style={styles.visitors}>{metric?.visitors ?? 0} visitors</div>
    </div>
  );
}

function RankList({ title, rows }: { title: string; rows: { label: string; pageviews: number }[] }) {
  return (
    <div>
      <div style={styles.chartLabel}>{title}</div>
      {rows.length === 0 ? (
        <div style={styles.muted}>No visits in this period.</div>
      ) : (
        rows.map((row) => (
          <div key={row.label} style={styles.rankRow}>
            <span style={styles.rankLabel}>{row.label}</span>
            <span>{row.pageviews}</span>
          </div>
        ))
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: 18,
    marginBottom: 18,
  },
  eyebrow: { fontSize: 11, fontWeight: 700, letterSpacing: 1.4, color: "var(--text-muted)", marginBottom: 6 },
  title: { fontSize: 20, fontWeight: 800, margin: "0 0 14px" },
  empty: { padding: "8px 0" },
  emptyTitle: { fontWeight: 700, marginBottom: 6 },
  muted: { fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.45 },
  metrics: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 16 },
  metric: { background: "var(--navy-950)", border: "1px solid var(--border)", borderRadius: 10, padding: 12 },
  metricLabel: { fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: 0.6 },
  metricValue: { fontSize: 26, fontWeight: 800, marginTop: 4 },
  visitors: { fontSize: 12, color: "var(--text-secondary)", marginTop: 2 },
  chartLabel: { fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 8 },
  chart: { display: "flex", alignItems: "flex-end", gap: 3, height: 80, marginBottom: 16 },
  barWrap: { flex: 1, display: "flex", alignItems: "flex-end", height: "100%" },
  bar: { width: "100%", background: "var(--teal-400)", borderRadius: 3, minHeight: 4 },
  lists: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 },
  rankRow: { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, padding: "4px 0", borderBottom: "1px solid rgba(148,163,184,.08)" },
  rankLabel: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
};

"use client";

import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import { CORE_SERVICES } from "./lib/services";
import { useAuth } from "./components/AuthGate";
import WebsiteVisitorsCard from "./components/WebsiteVisitorsCard";
import Link from "next/link";
import { supabase } from "./lib/supabase";

export default function Home() {
  const { role } = useAuth();
  const [newInquiryCount, setNewInquiryCount] = useState<number | null>(null);

  useEffect(() => {
    if (role !== "admin") {
      setNewInquiryCount(null);
      return;
    }
    supabase
      .from("inquiries")
      .select("id", { count: "exact", head: true })
      .eq("status", "new")
      .then(({ count, error }) => {
        setNewInquiryCount(error ? null : count ?? 0);
      });
  }, [role]);

  return (
    <div style={styles.shell}>
      <Sidebar variant="root" />

      <main className="app-main" style={styles.main}>
        <header style={styles.header}>
          <div>
            <div style={styles.eyebrow}>WISE APP · CORE SERVICES</div>
            <h1 className="app-home-title" style={styles.h1}>WISE App</h1>
            <div style={styles.headerSub}>Open a core service dashboard.</div>
          </div>
        </header>

        {role === "admin" && <WebsiteVisitorsCard />}

        {role === "admin" && (
          <Link href="/admin/inquiries" style={styles.inquiryCard}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#38bdf8", marginBottom: 6 }}>Website inquiries</div>
            <div style={{ fontSize: 28, fontWeight: 800 }}>{newInquiryCount ?? "—"}</div>
            <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 4 }}>
              New requests waiting for review
            </div>
          </Link>
        )}

        <section style={styles.serviceGrid}>
          {CORE_SERVICES.map((service) => (
            <Link key={service.id} href={service.href} style={{ ...styles.serviceCard, borderColor: service.accent }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: service.accent, marginBottom: 8 }}>
                {service.icon} {service.title}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.45 }}>{service.summary}</div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    display: "flex",
    flexDirection: "column",
    minHeight: "100vh",
  },
  main: { padding: "48px 40px 60px", maxWidth: 1200, width: "100%", margin: "0 auto" },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 32,
    gap: 20,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: 2,
    color: "var(--text-muted)",
    marginBottom: 12,
  },
  h1: { fontSize: 48, fontWeight: 800, margin: 0, letterSpacing: -1 },
  headerSub: { fontSize: 14, color: "var(--text-secondary)", marginTop: 10 },
  inquiryCard: {
    display: "block",
    background: "var(--navy-900)",
    border: "1px solid #38bdf8",
    borderRadius: 12,
    padding: 18,
    textDecoration: "none",
    color: "inherit",
    marginBottom: 18,
    maxWidth: 280,
  },
  serviceGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: 12,
    marginBottom: 36,
  },
  serviceCard: {
    display: "block",
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: 18,
    textDecoration: "none",
    color: "inherit",
  },
};

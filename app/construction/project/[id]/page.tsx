"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Sidebar from "../../../components/Sidebar";
import ConstructionProjectWorkspace from "../../../components/ConstructionProjectWorkspace";
import { supabase, type WaProject } from "../../../lib/supabase";

export default function ConstructionProjectPage({ params }: { params: { id: string } }) {
  const [project, setProject] = useState<WaProject | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from("wa_projects")
      .select("*")
      .eq("id", params.id)
      .single()
      .then(({ data }) => {
        setProject((data as WaProject) ?? null);
        setLoading(false);
      });
  }, [params.id]);

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />
      <main style={styles.main}>
        <div style={styles.eyebrow}>
          <Link href="/" style={styles.crumbLink}>
            Overview
          </Link>{" "}
          / Construction Supervision
        </div>

        {loading && <div style={styles.note}>Loading…</div>}
        {!loading && !project && <div style={styles.note}>Project not found.</div>}

        {project && (
          <>
            <h1 style={styles.h1}>{project.name}</h1>
            <div style={styles.sub}>{project.location}</div>
            <ConstructionProjectWorkspace projectId={project.id} />
          </>
        )}
      </main>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "48px 40px 60px", maxWidth: 1600, width: "100%", margin: "0 auto" },
  eyebrow: { fontSize: 12, fontWeight: 700, letterSpacing: 1, color: "var(--text-muted)", marginBottom: 10 },
  crumbLink: { color: "var(--teal-400)", textDecoration: "none" },
  h1: { fontSize: 32, fontWeight: 800, margin: 0, letterSpacing: -0.5 },
  sub: { fontSize: 13, color: "var(--text-secondary)", margin: "6px 0 26px" },
  note: {
    background: "var(--navy-900)",
    border: "1px solid var(--border)",
    borderRadius: 10,
    padding: "14px 16px",
    fontSize: 13,
    color: "var(--text-secondary)",
  },
};

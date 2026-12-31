"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "../../components/Sidebar";
import { useAuth } from "../../components/AuthGate";
import { supabase } from "../../lib/supabase";
import {
  INQUIRY_STATUSES,
  formatPeso,
  formatReceived,
  type Inquiry,
  type InquiryStatus,
} from "../../lib/inquiries";

export default function InquiriesPage() {
  const router = useRouter();
  const { role } = useAuth();
  const blocked = role !== "admin";

  const [rows, setRows] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [serviceFilter, setServiceFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (blocked) router.replace("/");
  }, [blocked, router]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: queryError } = await supabase
      .from("inquiries")
      .select("*")
      .order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    else setRows((data ?? []) as Inquiry[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!blocked) void load();
  }, [blocked, load]);

  const services = useMemo(() => {
    return Array.from(new Set(rows.map((r) => r.service).filter((s): s is string => !!s))).sort();
  }, [rows]);

  const visible = useMemo(() => {
    return rows.filter((row) => {
      if (statusFilter !== "all" && row.status !== statusFilter) return false;
      if (serviceFilter !== "all" && (row.service ?? "") !== serviceFilter) return false;
      return true;
    });
  }, [rows, statusFilter, serviceFilter]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const newCount = rows.filter((r) => r.status === "new").length;

  async function save(patch: Partial<Inquiry>) {
    if (!selected) return;
    setSaving(true);
    setError(null);
    const { error: updateError } = await supabase.from("inquiries").update(patch).eq("id", selected.id);
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    await load();
  }

  if (blocked) return null;

  return (
    <div style={styles.shell}>
      <Sidebar variant="secondary" />
      <main style={styles.main}>
        <header style={styles.header}>
          <div>
            <div style={styles.eyebrow}>ADMIN · WEBSITE REQUESTS</div>
            <h1 style={styles.h1}>Inquiries</h1>
            <div style={styles.sub}>
              Requests submitted from the website. {newCount} still marked new.
            </div>
          </div>
        </header>

        {error && <div style={styles.banner}>{error}</div>}

        <div style={styles.filters}>
          <label style={styles.label}>
            Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={styles.input}>
              <option value="all">All statuses</option>
              {INQUIRY_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <label style={styles.label}>
            Service
            <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} style={styles.input}>
              <option value="all">All services</option>
              {services.map((service) => (
                <option key={service} value={service}>
                  {service}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <div style={styles.empty}>Loading inquiries…</div>
        ) : visible.length === 0 ? (
          <div style={styles.empty}>No inquiries match these filters.</div>
        ) : (
          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  {["Received", "Name", "Contact", "Service", "Message", "Source", "Status"].map((h) => (
                    <th key={h} style={styles.th}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id} style={styles.tr} onClick={() => setSelectedId(row.id)}>
                    <td style={styles.td}>{formatReceived(row.created_at)}</td>
                    <td style={styles.td}>{row.name}</td>
                    <td style={styles.td}>
                      {row.email}
                      {row.phone ? ` · ${row.phone}` : ""}
                    </td>
                    <td style={styles.td}>{row.service ?? "—"}</td>
                    <td style={{ ...styles.td, maxWidth: 280 }}>{row.message}</td>
                    <td style={styles.td}>{row.source}</td>
                    <td style={styles.td}>{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {selected && (
        <InquiryDrawer
          inquiry={selected}
          saving={saving}
          onClose={() => setSelectedId(null)}
          onSave={save}
        />
      )}
    </div>
  );
}

function InquiryDrawer({
  inquiry,
  saving,
  onClose,
  onSave,
}: {
  inquiry: Inquiry;
  saving: boolean;
  onClose: () => void;
  onSave: (patch: Partial<Inquiry>) => Promise<void>;
}) {
  const [status, setStatus] = useState(inquiry.status);
  const [quoted, setQuoted] = useState(inquiry.quoted_amount?.toString() ?? "");
  const [decidedOn, setDecidedOn] = useState(inquiry.decided_on ?? "");
  const [notes, setNotes] = useState(inquiry.notes ?? "");

  useEffect(() => {
    setStatus(inquiry.status);
    setQuoted(inquiry.quoted_amount?.toString() ?? "");
    setDecidedOn(inquiry.decided_on ?? "");
    setNotes(inquiry.notes ?? "");
  }, [inquiry]);

  return (
    <div style={styles.overlay} onClick={onClose}>
      <aside style={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div style={styles.drawerHead}>
          <div>
            <div style={styles.eyebrow}>INQUIRY</div>
            <h2 style={styles.h2}>{inquiry.name}</h2>
          </div>
          <button type="button" onClick={onClose} style={styles.closeBtn}>
            Close
          </button>
        </div>

        <dl style={styles.dl}>
          <div><dt>Received</dt><dd>{formatReceived(inquiry.created_at)}</dd></div>
          <div><dt>Email</dt><dd>{inquiry.email}</dd></div>
          <div><dt>Phone</dt><dd>{inquiry.phone ?? "—"}</dd></div>
          <div><dt>Organization</dt><dd>{inquiry.organization ?? "—"}</dd></div>
          <div><dt>Service</dt><dd>{inquiry.service ?? "—"}</dd></div>
          <div><dt>Source</dt><dd>{inquiry.source}</dd></div>
          <div><dt>Quoted amount</dt><dd>{formatPeso(inquiry.quoted_amount)}</dd></div>
        </dl>

        <div style={styles.message}>{inquiry.message}</div>

        <label style={styles.label}>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={styles.input}>
            {INQUIRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label style={styles.label}>
          Quoted amount (₱)
          <input
            type="number"
            min={0}
            step="0.01"
            value={quoted}
            onChange={(e) => setQuoted(e.target.value)}
            style={styles.input}
          />
        </label>
        <label style={styles.label}>
          Decided on
          <input type="date" value={decidedOn} onChange={(e) => setDecidedOn(e.target.value)} style={styles.input} />
        </label>
        <label style={styles.label}>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} style={{ ...styles.input, minHeight: 90 }} />
        </label>

        <button
          type="button"
          disabled={saving}
          style={styles.saveBtn}
          onClick={() =>
            onSave({
              status: status as InquiryStatus,
              quoted_amount: quoted === "" ? null : Number(quoted),
              decided_on: decidedOn || null,
              notes: notes.trim() || null,
            })
          }
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </aside>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: { display: "flex", flexDirection: "column", minHeight: "100vh" },
  main: { padding: "40px 40px 60px", maxWidth: 1280, width: "100%", margin: "0 auto" },
  header: { marginBottom: 22 },
  eyebrow: { fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "var(--text-muted)", marginBottom: 10 },
  h1: { fontSize: 40, fontWeight: 800, margin: 0 },
  h2: { fontSize: 22, fontWeight: 800, margin: 0 },
  sub: { fontSize: 14, color: "var(--text-secondary)", marginTop: 8 },
  banner: { background: "rgba(248,113,113,0.1)", border: "1px solid var(--danger)", color: "var(--danger)", borderRadius: 8, padding: "10px 14px", marginBottom: 14, fontSize: 13 },
  filters: { display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" },
  label: { display: "flex", flexDirection: "column", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--text-muted)", marginBottom: 12 },
  input: { background: "var(--navy-900)", color: "var(--text-primary)", border: "1px solid var(--border)", borderRadius: 8, padding: "8px 12px", fontSize: 13 },
  empty: { padding: 28, border: "1px dashed var(--border)", borderRadius: 12, color: "var(--text-muted)", textAlign: "center" },
  tableWrap: { overflowX: "auto", border: "1px solid var(--border)", borderRadius: 12 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { textAlign: "left", padding: "10px 12px", color: "var(--text-muted)", fontSize: 11, letterSpacing: 0.4, textTransform: "uppercase", borderBottom: "1px solid var(--border)" },
  tr: { cursor: "pointer" },
  td: { padding: "10px 12px", borderBottom: "1px solid rgba(148,163,184,.08)", verticalAlign: "top", whiteSpace: "pre-wrap" },
  overlay: { position: "fixed", inset: 0, background: "rgba(5,10,20,0.55)", display: "flex", justifyContent: "flex-end", zIndex: 40 },
  drawer: { width: "min(460px, 100%)", height: "100%", background: "var(--navy-900)", borderLeft: "1px solid var(--border)", padding: 24, overflowY: "auto" },
  drawerHead: { display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 16 },
  closeBtn: { background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border)", borderRadius: 8, padding: "6px 10px", cursor: "pointer" },
  dl: { display: "grid", gap: 8, margin: "0 0 14px", fontSize: 13 },
  message: { whiteSpace: "pre-wrap", background: "var(--navy-950)", border: "1px solid var(--border)", borderRadius: 10, padding: 12, fontSize: 13, marginBottom: 16 },
  saveBtn: { background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))", color: "var(--navy-950)", border: "none", borderRadius: 8, padding: "10px 16px", fontWeight: 700, cursor: "pointer" },
};

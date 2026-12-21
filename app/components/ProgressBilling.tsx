"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

interface Billing {
  id: number;
  billing_no: number;
  payment_label: string;
  cutoff_date: string;
  previous_cutoff_date: string | null;
  created_at: string;
}
interface ItemAsOf {
  item_no: string; description: string; seq: number; unit: string | null;
  qty: number | null; unit_cost: number | null; amount: number; as_of_pct: number;
}
interface ProjectMeta { name: string; location: string | null }
interface MainItem { main_no: number; description: string; seq: number }

const peso = (n: number) => `₱ ${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtQty = (n: number | null) => (n == null ? "-" : n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const fmtPct = (n: number) => (Math.abs(n) < 0.005 ? "-" : n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const fmtDate = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export default function ProgressBilling({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<ProjectMeta | null>(null);
  const [contractAmount, setContractAmount] = useState<number>(0);
  const [billings, setBillings] = useState<Billing[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [currentItems, setCurrentItems] = useState<ItemAsOf[]>([]);
  const [previousItems, setPreviousItems] = useState<ItemAsOf[]>([]);
  const [mainItems, setMainItems] = useState<MainItem[]>([]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);

  function toggleMain(mainNo: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(mainNo)) next.delete(mainNo);
      else next.add(mainNo);
      return next;
    });
  }

  const [showNewForm, setShowNewForm] = useState(false);
  const [cutoffDate, setCutoffDate] = useState("");
  const [customLabel, setCustomLabel] = useState("");
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);

  async function loadBillings() {
    const { data } = await supabase.rpc("pm_progress_billings", { p_project_id: projectId });
    const rows = (data ?? []) as Billing[];
    setBillings(rows);
    return rows;
  }

  useEffect(() => {
    supabase.from("wa_projects").select("name, location").eq("id", projectId).single().then(({ data }) => {
      if (data) setProject(data as ProjectMeta);
    });
    supabase.rpc("pm_project_kpis", { p_project_id: projectId }).then(({ data }) => {
      const row = (data ?? [])[0];
      if (row) setContractAmount(Number(row.original_contract_amount));
    });
    supabase.rpc("pm_pow_main_items", { p_project_id: projectId }).then(({ data }) => {
      const rows = ((data ?? []) as MainItem[]).slice().sort((a, b) => a.seq - b.seq);
      setMainItems(rows);
    });
    loadBillings().then((rows) => {
      setSelectedId((prev) => prev ?? rows[0]?.id ?? null);
      setLoading(false);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  const selected = billings.find((b) => b.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) {
      setCurrentItems([]);
      setPreviousItems([]);
      return;
    }
    supabase
      .rpc("pm_item_progress_as_of", { p_project_id: projectId, p_as_of: selected.cutoff_date })
      .then(({ data }) => setCurrentItems((data ?? []) as ItemAsOf[]));
    if (selected.previous_cutoff_date) {
      supabase
        .rpc("pm_item_progress_as_of", { p_project_id: projectId, p_as_of: selected.previous_cutoff_date })
        .then(({ data }) => setPreviousItems((data ?? []) as ItemAsOf[]));
    } else {
      setPreviousItems([]);
    }
  }, [selected, projectId]);

  const rows = useMemo(() => {
    const prevByItem: Record<string, number> = {};
    for (const p of previousItems) prevByItem[p.item_no] = p.as_of_pct;
    return currentItems.map((it) => {
      const totalPct = it.as_of_pct;
      const prevPct = prevByItem[it.item_no] ?? 0;
      const thisPct = totalPct - prevPct;
      const weightPct = contractAmount > 0 ? (it.amount / contractAmount) * 100 : 0;
      return {
        ...it,
        weightPct,
        prevPct, thisPct, totalPct,
        prevQty: it.qty != null ? (it.qty * prevPct) / 100 : null,
        thisQty: it.qty != null ? (it.qty * thisPct) / 100 : null,
        totalQty: it.qty != null ? (it.qty * totalPct) / 100 : null,
        prevWt: weightPct * (prevPct / 100),
        thisWt: weightPct * (thisPct / 100),
        totalWt: weightPct * (totalPct / 100),
        prevAmt: it.amount * (prevPct / 100),
        thisAmt: it.amount * (thisPct / 100),
        totalAmt: it.amount * (totalPct / 100),
      };
    });
  }, [currentItems, previousItems, contractAmount]);

  const totals = useMemo(
    () => ({
      amount: rows.reduce((s, r) => s + r.amount, 0),
      weightPct: rows.reduce((s, r) => s + r.weightPct, 0),
      prevWt: rows.reduce((s, r) => s + r.prevWt, 0),
      thisWt: rows.reduce((s, r) => s + r.thisWt, 0),
      totalWt: rows.reduce((s, r) => s + r.totalWt, 0),
      prevAmt: rows.reduce((s, r) => s + r.prevAmt, 0),
      thisAmt: rows.reduce((s, r) => s + r.thisAmt, 0),
      totalAmt: rows.reduce((s, r) => s + r.totalAmt, 0),
    }),
    [rows]
  );

  const grouped = useMemo(() => {
    const byMain: Record<number, typeof rows> = {};
    for (const r of rows) {
      const mainNo = parseInt(r.item_no.split(".")[0], 10);
      if (!byMain[mainNo]) byMain[mainNo] = [];
      byMain[mainNo].push(r);
    }
    return mainItems.map((m) => {
      const details = (byMain[m.main_no] ?? []).slice().sort((a, b) => a.seq - b.seq);
      const agg = details.reduce(
        (acc, r) => ({
          amount: acc.amount + r.amount,
          weightPct: acc.weightPct + r.weightPct,
          prevWt: acc.prevWt + r.prevWt,
          thisWt: acc.thisWt + r.thisWt,
          totalWt: acc.totalWt + r.totalWt,
          prevAmt: acc.prevAmt + r.prevAmt,
          thisAmt: acc.thisAmt + r.thisAmt,
          totalAmt: acc.totalAmt + r.totalAmt,
        }),
        { amount: 0, weightPct: 0, prevWt: 0, thisWt: 0, totalWt: 0, prevAmt: 0, thisAmt: 0, totalAmt: 0 }
      );
      return { main: m, details, agg };
    });
  }, [rows, mainItems]);

  async function createBilling() {
    if (!cutoffDate) return;
    setCreating(true);
    setCreateMsg(null);
    const { data, error } = await supabase.rpc("pm_create_progress_billing", {
      p_project_id: projectId,
      p_cutoff_date: cutoffDate,
      p_payment_label: customLabel.trim() || null,
    });
    setCreating(false);
    if (error) {
      setCreateMsg(`Error: ${error.message}`);
      return;
    }
    const rows = await loadBillings();
    const created = data as Billing;
    setSelectedId(created?.id ?? rows[0]?.id ?? null);
    setShowNewForm(false);
    setCutoffDate("");
    setCustomLabel("");
  }

  if (loading) return <div style={styles.msg}>Loading billings…</div>;

  return (
    <div>
      <div style={{ ...styles.toolbar }} className="no-print">
        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)" }}>
          BILLING{" "}
          <select
            value={selectedId ?? ""}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            style={styles.select}
          >
            {billings.length === 0 && <option value="">No billings yet</option>}
            {billings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.payment_label} — as of {fmtDate(b.cutoff_date)}
              </option>
            ))}
          </select>
        </label>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={() => setShowNewForm((v) => !v)} style={styles.ghostBtn}>
            + New billing
          </button>
          {selected && (
            <button onClick={() => window.print()} style={styles.button}>
              Print / Save as PDF
            </button>
          )}
        </div>
      </div>

      {showNewForm && (
        <div style={{ ...styles.card, marginBottom: 16 }} className="no-print">
          <div style={styles.cardTitle}>Generate a new billing</div>
          <p style={styles.p}>
            Pick the cutoff date for this payment. &ldquo;Previous&rdquo; on the
            statement will be pulled from the last billing you generated, not
            just the latest reporting month.
          </p>
          <div style={styles.row}>
            <label style={styles.label}>
              Cutoff date
              <input type="date" value={cutoffDate} onChange={(e) => setCutoffDate(e.target.value)} style={styles.input} />
            </label>
            <label style={styles.label}>
              Payment label (optional)
              <input
                placeholder={`e.g. ${billings.length + 1}${billings.length === 0 ? "st" : billings.length === 1 ? "nd" : billings.length === 2 ? "rd" : "th"} Partial Payment`}
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value)}
                style={styles.input}
              />
            </label>
          </div>
          <button onClick={createBilling} disabled={creating || !cutoffDate} style={styles.button}>
            {creating ? "Generating…" : "Generate billing"}
          </button>
          {createMsg && <div style={styles.msg}>{createMsg}</div>}
        </div>
      )}

      {!selected ? (
        <div style={styles.card}>No billings yet — generate the first one above.</div>
      ) : (
        <div style={styles.sowa} id="sowa-sheet">
          <div style={styles.sowaTitle}>
            STATEMENT OF WORK ACCOMPLISHED
            {project?.name ? <> IN THE {project.name.toUpperCase()}</> : null}
          </div>
          {project?.location && <div style={styles.sowaSub}>{project.location.toUpperCase()}</div>}
          <div style={styles.sowaSub}>as of {fmtDate(selected.cutoff_date)}</div>

          <div style={styles.sowaMeta}>
            <div>
              Payment No.: <span style={styles.underline}>{selected.payment_label}</span>
            </div>
            <div>
              Project Cost: <span style={styles.underline}>Php {contractAmount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </div>
          </div>

          <table style={styles.table}>
            <thead>
              <tr>
                <th style={{ ...styles.th, ...styles.thLeft }} rowSpan={3}>DESCRIPTION</th>
                <th style={styles.th} rowSpan={3}>UNIT</th>
                <th style={styles.th} colSpan={3}>CONTRACT</th>
                <th style={styles.th} colSpan={4}>ACCOMPLISHMENT</th>
                <th style={styles.th} colSpan={2}>TOTAL WORK ACCOMPLISHED</th>
                <th style={styles.th} rowSpan={3}>UNIT COST</th>
                <th style={styles.th} rowSpan={3}>TOTAL COST</th>
              </tr>
              <tr>
                <th style={styles.th} rowSpan={2}>QTY.</th>
                <th style={styles.th} rowSpan={2}>% WT.</th>
                <th style={styles.th} rowSpan={2}>AMOUNT</th>
                <th style={styles.th} colSpan={2}>PREVIOUS</th>
                <th style={styles.th} colSpan={2}>THIS PAYMENT</th>
                <th style={styles.th} rowSpan={2}>QTY.</th>
                <th style={styles.th} rowSpan={2}>% WT.</th>
              </tr>
              <tr>
                <th style={styles.th}>QTY.</th>
                <th style={styles.th}>% WT.</th>
                <th style={styles.th}>QTY.</th>
                <th style={styles.th}>% WT.</th>
              </tr>
            </thead>
            <tbody>
              {grouped.map((g) => {
                const isOpen = expanded.has(g.main.main_no);
                return (
                  <Fragment key={`main-${g.main.main_no}`}>
                    <tr
                      onClick={() => toggleMain(g.main.main_no)}
                      style={{ ...styles.mainRow, cursor: "pointer" }}
                    >
                      <td style={{ ...styles.td, ...styles.tdLeft, fontWeight: 700 }}>
                        <span style={{ ...styles.chevron, display: "inline-block" }} className="no-print">
                          {isOpen ? "▾" : "▸"}
                        </span>{" "}
                        {g.main.main_no}. {g.main.description}
                      </td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>{fmtPct(g.agg.weightPct)}</td>
                      <td style={styles.td}>{g.agg.amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>{fmtPct(g.agg.prevWt)}</td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>{fmtPct(g.agg.thisWt)}</td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>{fmtPct(g.agg.totalWt)}</td>
                      <td style={styles.td}>-</td>
                      <td style={styles.td}>
                        {g.agg.thisAmt > 0.005
                          ? g.agg.totalAmt.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                          : "-"}
                      </td>
                    </tr>
                    {g.details.map((r) => (
                      <tr
                        key={r.item_no}
                        className="detail-row"
                        style={{ display: isOpen ? "table-row" : "none" }}
                      >
                        <td style={{ ...styles.td, ...styles.tdLeft, ...styles.detailTd }}>
                          {r.item_no} {r.description}
                        </td>
                        <td style={styles.td}>{r.unit ?? ""}</td>
                        <td style={styles.td}>{fmtQty(r.qty)}</td>
                        <td style={styles.td}>{fmtPct(r.weightPct)}</td>
                        <td style={styles.td}>{r.amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td style={styles.td}>{fmtQty(r.prevQty)}</td>
                        <td style={styles.td}>{fmtPct(r.prevWt)}</td>
                        <td style={styles.td}>{fmtQty(r.thisQty)}</td>
                        <td style={styles.td}>{fmtPct(r.thisWt)}</td>
                        <td style={styles.td}>{fmtQty(r.totalQty)}</td>
                        <td style={styles.td}>{fmtPct(r.totalWt)}</td>
                        <td style={styles.td}>{r.unit_cost != null ? r.unit_cost.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "-"}</td>
                        <td style={styles.td}>{r.thisAmt > 0.005 ? r.totalAmt.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "-"}</td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
              <tr style={styles.totalRow}>
                <td style={{ ...styles.td, ...styles.tdLeft }} colSpan={3}></td>
                <td style={styles.td}>{fmtPct(totals.weightPct)}</td>
                <td style={styles.td}>{totals.amount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td style={styles.td}></td>
                <td style={styles.td}>{fmtPct(totals.prevWt)}</td>
                <td style={styles.td}></td>
                <td style={styles.td}>{fmtPct(totals.thisWt)}</td>
                <td style={styles.td}></td>
                <td style={styles.td}>{fmtPct(totals.totalWt)}</td>
                <td style={styles.td}></td>
                <td style={styles.td}>{peso(totals.totalAmt)}</td>
              </tr>
            </tbody>
          </table>

          <div style={styles.certifyRow}>
            <div style={styles.certifyText}>
              This is to certify that the scope of work itemized above have been
              accomplished in accordance with the approved{" "}
              <span style={styles.underline}>Contract</span>.
            </div>
            <div style={styles.summaryBlock}>
              <div style={styles.summaryLine}>
                <span>TOTAL AMOUNT OF ACCOMPLISHED TO DATE</span>
                <span>{peso(totals.totalAmt)}</span>
              </div>
              <div style={styles.summaryLine}>
                <span>LESS PREVIOUS COLLECTION</span>
                <span>{peso(totals.prevAmt)}</span>
              </div>
              <div style={{ ...styles.summaryLine, fontWeight: 800, color: "var(--teal-400)", borderTop: "1px solid var(--border)", paddingTop: 6, marginTop: 4 }}>
                <span>AMOUNT DUE THIS {selected.payment_label.toUpperCase()}</span>
                <span>{peso(totals.thisAmt)}</span>
              </div>
            </div>
          </div>

          <div style={styles.signBlock}>
            <div style={styles.signCol}>
              <div style={styles.signLine} />
              <div>Contractor</div>
            </div>
          </div>

          <div style={styles.signBlock}>
            <div style={styles.signCol}>
              <div style={{ fontWeight: 700, marginBottom: 30 }}>RECOMMENDED INSPECTION COMMITTEE:</div>
              <div style={styles.signLine} />
            </div>
            <div style={styles.signCol}>
              <div style={{ fontWeight: 700, marginBottom: 30 }}>APPROVED FOR PAYMENT:</div>
              <div style={styles.signLine} />
            </div>
          </div>
        </div>
      )}

      <style>{`
        @page {
          size: landscape;
          margin: 10mm;
        }
        @media print {
          body * { visibility: hidden; }
          #sowa-sheet, #sowa-sheet * { visibility: visible; }
          #sowa-sheet {
            position: absolute; left: 0; top: 0; width: 100%;
            background: #fff !important;
            color: #111 !important;
            border: none !important;
          }
          #sowa-sheet * {
            color: #111 !important;
            background: transparent !important;
            border-color: #333 !important;
            text-decoration-color: #111 !important;
          }
          .no-print { display: none !important; }
          .detail-row { display: table-row !important; }
          #sowa-sheet table { font-size: 9px !important; table-layout: fixed !important; width: 100% !important; }
          #sowa-sheet th, #sowa-sheet td { padding: 3px 4px !important; }
        }
      `}</style>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  toolbar: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18, gap: 12, flexWrap: "wrap" },
  select: {
    background: "var(--navy-900)", color: "var(--text-primary)", border: "1px solid var(--border)",
    borderRadius: 8, padding: "8px 12px", fontSize: 13, marginLeft: 8, minWidth: 260,
  },
  ghostBtn: {
    background: "transparent", color: "var(--teal-400)", border: "1px solid var(--teal-500)",
    borderRadius: 8, padding: "8px 14px", fontWeight: 700, fontSize: 12, cursor: "pointer",
  },
  card: { background: "var(--navy-900)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 18px" },
  cardTitle: { fontSize: 13, fontWeight: 700, marginBottom: 8 },
  p: { fontSize: 12, color: "var(--text-secondary)", margin: "0 0 12px", lineHeight: 1.5, maxWidth: 520 },
  row: { display: "flex", gap: 12, marginBottom: 10 },
  label: { display: "flex", flexDirection: "column", gap: 4, fontSize: 11, fontWeight: 700, color: "var(--text-muted)", flex: 1 },
  input: {
    background: "var(--navy-950)", color: "var(--text-primary)", border: "1px solid var(--border)",
    borderRadius: 6, padding: "7px 10px", fontSize: 13, fontWeight: 400,
  },
  button: {
    background: "linear-gradient(135deg, var(--teal-500), var(--cyan-400))", color: "var(--navy-950)",
    border: "none", borderRadius: 8, padding: "9px 16px", fontWeight: 700, fontSize: 12.5, cursor: "pointer",
  },
  msg: { marginTop: 10, fontSize: 12, color: "var(--text-secondary)" },

  // SOWA sheet — same wording/layout as the standard form, but styled to
  // match the rest of the app (dark navy card, teal accents, app's default
  // typeface). The print stylesheet below switches this to a plain
  // black-on-white layout only when actually printing/exporting.
  sowa: {
    background: "var(--navy-900)",
    color: "var(--text-primary)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: "24px 28px",
  },
  sowaTitle: { textAlign: "center", fontWeight: 800, fontSize: 17, letterSpacing: 0.3, lineHeight: 1.5, color: "var(--text-primary)" },
  sowaSub: { textAlign: "center", fontWeight: 700, fontSize: 13, color: "var(--text-secondary)", letterSpacing: 0.5 },
  sowaMeta: { marginTop: 16, marginBottom: 16, fontSize: 13, color: "var(--text-secondary)" },
  underline: { textDecoration: "underline", textDecorationColor: "var(--teal-500)", color: "var(--teal-400)", fontWeight: 700 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 12, marginBottom: 4 },
  th: {
    border: "1px solid var(--border)",
    padding: "6px 8px",
    fontWeight: 700,
    textAlign: "center",
    color: "var(--text-muted)",
    fontSize: 10.5,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    background: "var(--navy-950)",
  },
  thLeft: { textAlign: "left" },
  td: { border: "1px solid var(--border)", padding: "5px 8px", textAlign: "right", fontSize: 12, color: "var(--text-primary)" },
  tdLeft: { textAlign: "left", color: "var(--text-primary)" },
  mainRow: { background: "var(--navy-950)" },
  chevron: { color: "var(--teal-400)", width: 12 },
  detailTd: { paddingLeft: 20, color: "var(--text-secondary)", fontWeight: 400 },
  totalRow: { fontWeight: 700, color: "var(--teal-400)", background: "var(--navy-950)" },
  certifyRow: { display: "flex", justifyContent: "space-between", gap: 24, marginTop: 20, alignItems: "flex-start", flexWrap: "wrap" },
  certifyText: { fontSize: 12.5, maxWidth: 320, lineHeight: 1.6, color: "var(--text-secondary)" },
  summaryBlock: { fontSize: 13, minWidth: 320, color: "var(--text-primary)" },
  summaryLine: { display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0" },
  signBlock: { display: "flex", justifyContent: "space-around", gap: 24, marginTop: 40, textAlign: "center" },
  signCol: { fontSize: 12.5, minWidth: 200, color: "var(--text-secondary)" },
  signLine: { borderTop: "1px solid var(--border)", marginBottom: 4, marginTop: 40 },
};

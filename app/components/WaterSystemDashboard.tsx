"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

type Project = { id: string; name: string };
type Production = { period: string; source: string; volume_cum: number };
type Consumption = { period: string; barangay: string; source: string | null; volume_cum: number };
type Cost = { period: string; cost_type: string; ref: string | null; amount: number };
type DashboardView = "operations" | "financial" | "sensitivity";

const COLORS = ["#315aa0", "#f28b22", "#29a3d7", "#7d9fd0", "#63b48b"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const number = (value: number, digits = 0) =>
  value.toLocaleString("en-PH", { maximumFractionDigits: digits, minimumFractionDigits: digits });
const money = (value: number) => `₱${number(value)}`;
const month = (period: string) => {
  const parsed = new Date(`${period}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? period.slice(0, 3) : MONTHS[parsed.getMonth()];
};

function sumBy<T>(rows: T[], key: (row: T) => string, value: (row: T) => number) {
  const totals = new Map<string, number>();
  rows.forEach((row) => totals.set(key(row), (totals.get(key(row)) ?? 0) + value(row)));
  return totals;
}

export default function WaterSystemDashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [view, setView] = useState<DashboardView>("operations");
  const [production, setProduction] = useState<Production[]>([]);
  const [consumption, setConsumption] = useState<Consumption[]>([]);
  const [costs, setCosts] = useState<Cost[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState("all");
  const [barangayFilter, setBarangayFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [lossReduction, setLossReduction] = useState(10);

  useEffect(() => {
    supabase
      .from("wa_projects")
      .select("id, name")
      .eq("pillar", "water-systems")
      .eq("sub_pillar", "operations-monitoring")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const rows = (data ?? []) as Project[];
        setProjects(rows);
        setProjectId(rows[0]?.id ?? "");
        if (!rows.length) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    Promise.all([
      supabase.from("core_water_production").select("period, source, volume_cum").eq("project_id", projectId).order("period"),
      supabase.from("core_water_consumption").select("period, barangay, source, volume_cum").eq("project_id", projectId).order("period"),
      supabase.from("core_water_costs").select("period, cost_type, ref, amount").eq("project_id", projectId).order("period"),
    ]).then(([prod, cons, cost]) => {
      setProduction((prod.data ?? []) as Production[]);
      setConsumption((cons.data ?? []) as Consumption[]);
      setCosts((cost.data ?? []) as Cost[]);
      setLoading(false);
    });
  }, [projectId]);

  const months = useMemo(
    () => Array.from(new Set([...production.map((r) => r.period), ...consumption.map((r) => r.period)])).sort(),
    [production, consumption]
  );
  const barangays = useMemo(() => Array.from(new Set(consumption.map((r) => r.barangay))).sort(), [consumption]);
  const sources = useMemo(() => Array.from(new Set(production.map((r) => r.source))).sort(), [production]);

  const filteredProd = production.filter(
    (r) => (monthFilter === "all" || r.period === monthFilter) && (sourceFilter === "all" || r.source === sourceFilter)
  );
  const filteredCons = consumption.filter(
    (r) =>
      (monthFilter === "all" || r.period === monthFilter) &&
      (barangayFilter === "all" || r.barangay === barangayFilter) &&
      (sourceFilter === "all" || r.source === sourceFilter)
  );
  const filteredCosts = costs.filter((r) => monthFilter === "all" || r.period === monthFilter);

  const prodByMonth = sumBy(filteredProd, (r) => r.period, (r) => Number(r.volume_cum));
  const consByMonth = sumBy(filteredCons, (r) => r.period, (r) => Number(r.volume_cum));
  const consByBarangay = Array.from(sumBy(filteredCons, (r) => r.barangay, (r) => Number(r.volume_cum))).sort((a, b) => b[1] - a[1]);
  const prodBySource = Array.from(sumBy(filteredProd, (r) => r.source, (r) => Number(r.volume_cum))).sort((a, b) => b[1] - a[1]);
  const costByMonth = sumBy(filteredCosts, (r) => r.period, (r) => Number(r.amount));
  const costByType = Array.from(sumBy(filteredCosts, (r) => r.cost_type, (r) => Number(r.amount))).sort((a, b) => b[1] - a[1]);
  const totalProduction = filteredProd.reduce((sum, row) => sum + Number(row.volume_cum), 0);
  const totalConsumption = filteredCons.reduce((sum, row) => sum + Number(row.volume_cum), 0);
  const totalLoss = totalProduction - totalConsumption;
  const lossRate = totalProduction ? totalLoss / totalProduction : 0;
  const totalCost = filteredCosts.reduce((sum, row) => sum + Number(row.amount), 0);
  const projectedLoss = Math.max(0, totalLoss * (1 - lossReduction / 100));
  const recoveredWater = totalLoss - projectedLoss;
  const energyPerM3 = totalConsumption ? totalCost / totalConsumption : 0;

  if (!loading && projects.length === 0) {
    return (
      <div className="water-empty">
        <strong>No Operations Monitoring project yet</strong>
        <p>Create a project and import the Water Operations workbook to populate this dashboard.</p>
        <Link href="/projects/new?pillar=water-systems" className="water-primary-action">+ New Project</Link>
      </div>
    );
  }

  return (
    <section className="water-dashboard-shell" aria-label="Waterworks dashboard">
      <div className="water-dashboard-topbar">
        <div>
          <span className="water-kicker">WATERWORKS INTELLIGENCE</span>
          <h2>{view === "operations" ? "Operations Dashboard" : view === "financial" ? "Financial Dashboard" : "Sensitivity Analysis"}</h2>
        </div>
        <div className="water-project-tools">
          <label>
            Project
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          </label>
          {projectId && <Link href={`/projects/${projectId}/import`}>Import / update</Link>}
        </div>
      </div>

      <div className="water-view-tabs" role="tablist" aria-label="Dashboard view">
        <button className={view === "operations" ? "active" : ""} onClick={() => setView("operations")}>💧 Operations</button>
        <button className={view === "financial" ? "active" : ""} onClick={() => setView("financial")}>₱ Financial</button>
        <button className={view === "sensitivity" ? "active" : ""} onClick={() => setView("sensitivity")}>⌁ Sensitivity</button>
      </div>

      {loading ? <div className="water-loading">Loading water system data…</div> : (
        <div className="water-dashboard-layout">
          <div className="water-dashboard-main">
            {view === "operations" && (
              <>
                <div className="water-kpi-grid">
                  <Kpi label="Total Water Production" value={number(totalProduction)} unit="cu.m." />
                  <Kpi label="Total Water Consumption" value={number(totalConsumption)} unit="cu.m." />
                  <Kpi label="Water System Loss" value={number(totalLoss)} unit={`${number(lossRate * 100, 1)}% of production`} alert={lossRate > 0.25} />
                </div>
                <div className="water-chart-grid">
                  <Panel title="Monthly Production vs Consumption">
                    <LineChart labels={months.map(month)} series={[
                      { name: "Production", color: COLORS[0], values: months.map((m) => prodByMonth.get(m) ?? 0) },
                      { name: "Consumption", color: COLORS[1], values: months.map((m) => consByMonth.get(m) ?? 0) },
                    ]} />
                  </Panel>
                  <Panel title="Consumption Trend (Monthly)">
                    <AreaChart labels={months.map(month)} values={months.map((m) => consByMonth.get(m) ?? 0)} />
                  </Panel>
                  <Panel title="Consumption by Barangay">
                    <HorizontalBars rows={consByBarangay.slice(0, 12)} color={COLORS[0]} />
                  </Panel>
                  <Panel title="Production by Source">
                    <VerticalBars rows={prodBySource} />
                  </Panel>
                </div>
              </>
            )}

            {view === "financial" && (
              <>
                <div className="water-kpi-grid">
                  <Kpi label="Total Operating Cost" value={money(totalCost)} />
                  <Kpi label="Cost per Consumed cu.m." value={money(energyPerM3)} />
                  <Kpi label="Water Loss Cost Exposure" value={money(Math.max(0, totalLoss) * energyPerM3)} alert={lossRate > 0.25} />
                </div>
                <div className="water-chart-grid">
                  <Panel title="Monthly Operating Cost">
                    <VerticalBars rows={months.map((m) => [month(m), costByMonth.get(m) ?? 0])} moneyValues />
                  </Panel>
                  <Panel title="Operating Cost by Type">
                    <HorizontalBars rows={costByType} color={COLORS[1]} moneyValues />
                  </Panel>
                </div>
              </>
            )}

            {view === "sensitivity" && (
              <>
                <div className="water-sensitivity-control">
                  <div>
                    <span>Target reduction in current water loss</span>
                    <strong>{lossReduction}%</strong>
                  </div>
                  <input aria-label="Target water-loss reduction" type="range" min="0" max="50" step="5" value={lossReduction} onChange={(e) => setLossReduction(Number(e.target.value))} />
                </div>
                <div className="water-kpi-grid">
                  <Kpi label="Current Loss" value={number(totalLoss)} unit="cu.m." alert />
                  <Kpi label="Projected Loss" value={number(projectedLoss)} unit="cu.m." />
                  <Kpi label="Recoverable Water" value={number(recoveredWater)} unit="cu.m." />
                </div>
                <div className="water-chart-grid single">
                  <Panel title="Current vs Projected Water Balance">
                    <VerticalBars rows={[["Current loss", Math.max(0, totalLoss)], ["Projected loss", projectedLoss], ["Recovered", recoveredWater]]} />
                  </Panel>
                </div>
              </>
            )}
          </div>

          <aside className="water-filter-rail">
            <Filter label="Month" value={monthFilter} onChange={setMonthFilter} options={months.map((m) => [m, month(m)])} />
            <Filter label="Barangay" value={barangayFilter} onChange={setBarangayFilter} options={barangays.map((b) => [b, b])} />
            <Filter label="Water Source" value={sourceFilter} onChange={setSourceFilter} options={sources.map((s) => [s, s])} />
            <button className="water-clear" onClick={() => { setMonthFilter("all"); setBarangayFilter("all"); setSourceFilter("all"); }}>Clear filters</button>
          </aside>
        </div>
      )}
    </section>
  );
}

function Kpi({ label, value, unit, alert }: { label: string; value: string; unit?: string; alert?: boolean }) {
  return <div className={`water-kpi ${alert ? "alert" : ""}`}><span>{label}</span><strong>{value}</strong>{unit && <small>{unit}</small>}</div>;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="water-panel"><h3>{title}</h3>{children}</div>;
}

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return <label className="water-filter"><span>{label}</span><select value={value} onChange={(e) => onChange(e.target.value)}><option value="all">All {label.toLowerCase()}s</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>;
}

function LineChart({ labels, series }: { labels: string[]; series: { name: string; color: string; values: number[] }[] }) {
  const width = 620, height = 230, pad = { l: 48, r: 16, t: 18, b: 34 };
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const x = (i: number) => pad.l + (labels.length < 2 ? 0 : (i * (width - pad.l - pad.r)) / (labels.length - 1));
  const y = (v: number) => height - pad.b - (v / max) * (height - pad.t - pad.b);
  return <div className="water-svg-wrap"><svg viewBox={`0 0 ${width} ${height}`} role="img">
    {[0, .25, .5, .75, 1].map((p) => <g key={p}><line x1={pad.l} x2={width-pad.r} y1={y(max*p)} y2={y(max*p)} className="water-gridline"/><text x={pad.l-8} y={y(max*p)+4} textAnchor="end">{number(max*p)}</text></g>)}
    {labels.map((label, i) => <text key={`${label}-${i}`} x={x(i)} y={height-10} textAnchor="middle">{label}</text>)}
    {series.map((s) => <g key={s.name}><polyline points={s.values.map((v,i)=>`${x(i)},${y(v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="3"/>{s.values.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r="3" fill={s.color}/>)}</g>)}
  </svg><div className="water-legend">{series.map((s)=><span key={s.name}><i style={{background:s.color}}/>{s.name}</span>)}</div></div>;
}

function AreaChart({ labels, values }: { labels: string[]; values: number[] }) {
  const width=620,height=230,pad=28,max=Math.max(1,...values); const x=(i:number)=>pad+(labels.length<2?0:i*(width-pad*2)/(labels.length-1)); const y=(v:number)=>height-42-(v/max)*(height-70);
  const line=values.map((v,i)=>`${x(i)},${y(v)}`).join(" "); const area=`${pad},${height-42} ${line} ${width-pad},${height-42}`;
  return <div className="water-svg-wrap"><svg viewBox={`0 0 ${width} ${height}`}><defs><pattern id="waterHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="7" stroke="#315aa0" strokeWidth="2" opacity=".45"/></pattern></defs><polygon points={area} fill="url(#waterHatch)"/><polyline points={line} fill="none" stroke="#315aa0" strokeWidth="2"/>{labels.map((l,i)=><text key={`${l}-${i}`} x={x(i)} y={height-15} textAnchor="middle">{l}</text>)}</svg></div>;
}

function HorizontalBars({ rows, color, moneyValues }: { rows: [string, number][]; color: string; moneyValues?: boolean }) {
  const max=Math.max(1,...rows.map(([,v])=>v)); return <div className="water-hbars">{rows.map(([label,value])=><div className="water-hbar" key={label}><span title={label}>{label}</span><div><i style={{width:`${(value/max)*100}%`,background:color}}/></div><strong>{moneyValues?money(value):number(value)}</strong></div>)}</div>;
}

function VerticalBars({ rows, moneyValues }: { rows: [string, number][]; moneyValues?: boolean }) {
  const max=Math.max(1,...rows.map(([,v])=>v)); return <div className="water-vbars">{rows.map(([label,value],i)=><div className="water-vbar" key={label}><strong>{moneyValues?money(value):number(value)}</strong><div><i style={{height:`${Math.max(3,(value/max)*100)}%`,background:COLORS[i%COLORS.length]}}/></div><span title={label}>{label}</span></div>)}</div>;
}

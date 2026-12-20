"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { downloadCsv, fmtDate, useApi } from "@/lib/client";
import { inr } from "@/lib/fees";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, Loading, PageHead, ProgrammeSelect, Table, Th } from "@/components/admin/ui";

type Tab = "outstanding" | "defaulters" | "collection" | "activity";
const TABS: [Tab, string][] = [["outstanding", "Outstanding"], ["defaulters", "Overdue"], ["collection", "Collection"], ["activity", "Activity log"]];
const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank", cheque: "Cheque", online: "Online" };
const first = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 8) + "01";
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function FeeReports() {
  const [tab, setTab] = useState<Tab>("outstanding");
  const st = useStructure();
  const [prog, setProg] = useState(""); const [bat, setBat] = useState(""); const [from, setFrom] = useState(first()); const [to, setTo] = useState(today()); const [mode, setMode] = useState("");
  const url = useMemo(() => tab === "collection" ? `/api/admin/fees/payments?${new URLSearchParams({ from, to, ...(mode && { mode }) })}` : tab === "activity" ? "/api/admin/fees/activity" : `/api/admin/fees/reports?${new URLSearchParams({ type: tab, ...(prog && { programme_id: prog }), ...(bat && { batch_id: bat }) })}`, [tab, prog, bat, from, to, mode]);
  const { data: d, loading } = useApi<any>(url);

  const live = (d?.payments ?? []).filter((p: any) => p.status === "received");
  const collected = live.reduce((s: number, p: any) => s + (p.kind === "refund" ? -1 : 1) * p.amount, 0);
  const byMode = Object.entries<number>(live.reduce((a: any, p: any) => ({ ...a, [p.mode]: (a[p.mode] ?? 0) + (p.kind === "refund" ? -1 : 1) * p.amount }), {}));

  return (
    <>
      <PageHead title="Fee reports" sub="Who owes what, what was collected, and a log of every finance action.">
        {tab === "collection" && d?.payments && <button className="btn-ghost" onClick={() => downloadCsv(`fee-collection-${from}-to-${to}.csv`, [["Receipt", "Date", "Student ID", "Name", "Class", "Kind", "Mode", "Reference", "Amount", "Status", "Collected by"], ...d.payments.map((p: any) => [p.receipt_no, p.paid_on, p.std_id, p.name, p.class_name, p.kind, p.mode, p.reference, p.amount, p.status, p.collected_by_name])])}>Download CSV</button>}
        {(tab === "outstanding" || tab === "defaulters") && d?.rows && <button className="btn-ghost" onClick={() => downloadCsv(`fees-${tab}.csv`, [["Student ID", "Name", "Class", "Batch", "Mobile", "Total fee", "Paid", "Balance", "Overdue", "Next due"], ...d.rows.map((r: any) => [r.std_id, r.name, r.class_name, r.batch, r.mobile, r.netDue, r.paid, r.balance, r.overdue, r.nextDue ? `${r.nextDue.label} ${r.nextDue.due_date ?? ""}` : ""])])}>Download CSV</button>}
      </PageHead>
      <div className="mb-5 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 transition ${tab === k ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{l}</button>)}</div>

      {(tab === "outstanding" || tab === "defaulters") && <div className="mb-4 grid max-w-xl gap-3 sm:grid-cols-2"><ProgrammeSelect programmes={st.programmes} value={prog} onChange={(v) => { setProg(v); setBat(""); }} /><BatchSelect batches={st.batches} programmeId={prog} value={bat} onChange={setBat} /></div>}
      {tab === "collection" && <div className="mb-4 grid max-w-2xl gap-3 sm:grid-cols-3"><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="To" /><select value={mode} onChange={(e) => setMode(e.target.value)}><option value="">All modes</option>{Object.entries(MODE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>}

      {loading || !d ? <Loading /> : !d.success ? <p className="card text-sm text-red-600">{d.message}</p> : tab === "activity" ? (
        !d.entries.length ? <Empty>No finance activity yet.</Empty> : <Table><thead className="border-b border-slate-100"><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Details</Th></tr></thead><tbody className="divide-y divide-slate-100">{d.entries.map((r: any) => <tr key={r.id}><td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDate(r.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td className="px-4 py-2.5 font-semibold">{r.user_name}</td><td className="px-4 py-2.5"><span className="chip bg-slate-100 font-mono text-slate-700">{r.action}</span></td><td className="max-w-md truncate px-4 py-2.5 text-xs text-slate-500" title={JSON.stringify(r.details)}>{r.details ? JSON.stringify(r.details) : ""}</td></tr>)}</tbody></Table>
      ) : tab === "collection" ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3"><div className="card !py-3"><div className="text-2xl font-extrabold text-emerald-600">{inr(collected)}</div><div className="text-xs font-semibold uppercase text-slate-500">Net collected · {live.length} receipts</div></div>{byMode.map(([m, a]) => <div key={m} className="card !py-3"><div className="text-lg font-extrabold">{inr(a)}</div><div className="text-xs font-semibold uppercase text-slate-500">{MODE[m]}</div></div>)}</div>
          {!d.payments.length ? <Empty>No payments in this period.</Empty> : <Table><thead className="border-b border-slate-100"><tr><Th>Receipt</Th><Th>Date</Th><Th>Student</Th><Th>Mode</Th><Th>Amount</Th><Th>By</Th></tr></thead><tbody className="divide-y divide-slate-100">{d.payments.map((p: any) => <tr key={p.payment_id} className={p.status === "cancelled" ? "bg-slate-50 text-slate-400 line-through" : ""}><td className="px-4 py-2.5"><Link href={`/admin/fees/receipt/${p.payment_id}`} className="font-mono text-xs font-semibold text-brand-600 no-underline">{p.receipt_no}</Link></td><td className="px-4 py-2.5 text-xs">{fmtDate(p.paid_on)}</td><td className="px-4 py-2.5"><Link href={`/admin/fees/student/${p.user_id}`} className="font-semibold no-underline">{p.name}</Link><span className="block text-xs text-slate-400">{p.std_id}</span></td><td className="px-4 py-2.5 text-xs">{MODE[p.mode]}{p.reference ? ` · ${p.reference}` : ""}</td><td className={`px-4 py-2.5 font-bold ${p.kind === "refund" ? "text-red-600" : ""}`}>{p.kind === "refund" ? "−" : ""}{inr(p.amount)}</td><td className="px-4 py-2.5 text-xs">{p.collected_by_name}</td></tr>)}</tbody></Table>}
        </>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-3">{[["Students", d.totals.students, false], ["Total fee", inr(d.totals.netDue), false], ["Paid", inr(d.totals.paid), false], ["Balance", inr(d.totals.balance), true], ["Overdue", inr(d.totals.overdue), true]].map(([k, v, hot]) => <div key={k as string} className="card !py-3"><div className={`text-xl font-extrabold ${hot ? "text-amber-600" : ""}`}>{v}</div><div className="text-xs font-semibold uppercase text-slate-500">{k}</div></div>)}</div>
          {!d.rows.length ? <Empty>{tab === "defaulters" ? "No overdue fees 🎉" : "Nobody owes anything."}</Empty> : <Table><thead className="border-b border-slate-100"><tr><Th>Student</Th><Th>Batch</Th><Th>Total</Th><Th>Paid</Th><Th>Balance</Th><Th>Overdue</Th><Th>Next due</Th><Th /></tr></thead><tbody className="divide-y divide-slate-100">{d.rows.map((r: any) => <tr key={r.user_id}><td className="px-4 py-2.5"><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-400">{r.std_id} · {r.mobile}</div></td><td className="px-4 py-2.5 text-xs">{r.batch || r.class_name}</td><td className="px-4 py-2.5">{inr(r.netDue)}</td><td className="px-4 py-2.5 text-emerald-600">{inr(r.paid)}</td><td className="px-4 py-2.5 font-bold text-amber-600">{inr(r.balance)}</td><td className="px-4 py-2.5 font-bold text-red-600">{r.overdue ? inr(r.overdue) : "—"}</td><td className="px-4 py-2.5 text-xs">{r.nextDue ? `${r.nextDue.label}${r.nextDue.due_date ? " · " + fmtDate(r.nextDue.due_date) : ""}` : "—"}</td><td className="px-4 py-2.5 text-right"><Link href={`/admin/fees/student/${r.user_id}`} className="btn-primary !px-3 !py-1.5">Collect</Link></td></tr>)}</tbody></Table>}
        </>
      )}
    </>
  );
}

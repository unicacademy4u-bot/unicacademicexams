"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, fmtDate, useApi } from "@/lib/client";
import { inr } from "@/lib/fees";
import { Loading, PageHead } from "@/components/admin/ui";

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank transfer", cheque: "Cheque", online: "Online" };

export default function FeesHome() {
  const { data: d, loading } = useApi<any>("/api/admin/fees/overview");
  const [q, setQ] = useState(""); const [res, setRes] = useState<any[]>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    const id = setTimeout(async () => { const r = await api<{ results: any[] }>(`/api/admin/fees/students?q=${encodeURIComponent(q)}`); if (r.success) setRes(r.results); }, 250);
    return () => clearTimeout(id);
  }, [q]);

  if (loading || !d) return <Loading />;
  if (!d.success) return <p className="card text-sm text-red-600">{d.message}</p>;
  const staff = !!d.staff;                       // office staff: find a student, see their fee status, collect — no collection totals
  const Stat = ({ label, value, sub, tone = "text-brand-700" }: { label: string; value: string; sub?: string; tone?: string }) => <div className="card"><div className={`text-2xl font-extrabold ${tone}`}>{value}</div><div className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>{sub && <div className="text-[11px] text-slate-400">{sub}</div>}</div>;

  return (
    <>
      <PageHead title="Fee collection" sub={staff ? "Find a student, check their fee status and collect a payment. Receipts are issued automatically." : "Collect fees, issue receipts and see what is outstanding. Only the finance admin can see this section."} />

      <div className="card mb-6">
        <label htmlFor="fs">Find a student to collect from</label>
        <input id="fs" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name, student ID, mobile or email…" />
        {res.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
            {res.map((r) => (
              <li key={r.user_id}><Link href={`/admin/fees/student/${r.user_id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <span><span className="font-semibold">{r.name}</span><span className="block text-xs text-slate-500">{r.std_id} · {r.class_name} · {r.mobile}</span></span>
                <span className="text-right">{r.balance > 0 ? <><span className={`font-extrabold ${r.overdue > 0 ? "text-red-600" : "text-amber-600"}`}>{inr(r.balance)} due</span>{r.overdue > 0 && <span className="block text-[11px] text-red-500">{inr(r.overdue)} overdue</span>}</> : r.balance < 0 ? <span className="font-bold text-sky-600">{inr(-r.balance)} advance</span> : <span className="chip bg-emerald-100 text-emerald-700">Settled</span>}</span>
              </Link></li>))}
          </ul>)}
        {q.trim().length >= 2 && !res.length && <p className="mt-3 text-sm text-slate-500">No student found.</p>}
      </div>

      {!staff && <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Collected today" value={inr(d.collected.today)} tone="text-emerald-600" />
        <Stat label="This month" value={inr(d.collected.month)} tone="text-emerald-600" />
        <Stat label="This financial year" value={inr(d.collected.year)} sub={`since ${fmtDate(d.fyStart)}`} tone="text-emerald-600" />
        <Stat label="Outstanding" value={inr(d.outstanding)} sub={`${d.studentsOwing} students`} tone="text-amber-600" />
        <Stat label="Overdue" value={inr(d.overdue)} sub={`${d.studentsOverdue} students`} tone={d.overdue ? "text-red-600" : "text-emerald-600"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-bold">Recent receipts</h2>
          {!d.recent.length ? <p className="text-sm text-slate-500">No payments yet this financial year.</p> : (
            <table className="w-full text-sm"><tbody className="divide-y divide-slate-100">{d.recent.map((p: any) => (
              <tr key={p.payment_id}><td className="py-2.5"><Link href={`/admin/fees/receipt/${p.payment_id}`} className="font-mono text-xs font-semibold text-brand-600 hover:underline">{p.receipt_no}</Link></td>
                <td className="py-2.5"><Link href={`/admin/fees/student/${p.user_id}`} className="font-semibold hover:underline">{p.name}</Link><div className="text-xs text-slate-400">{p.std_id}</div></td>
                <td className="py-2.5 text-xs text-slate-500">{fmtDate(p.paid_on)} · {MODE[p.mode]}</td>
                <td className={`py-2.5 text-right font-bold ${p.kind === "refund" ? "text-red-600" : "text-emerald-600"}`}>{p.kind === "refund" ? "−" : ""}{inr(p.amount)}</td></tr>))}</tbody></table>)}
        </section>
        <div className="space-y-6">
          <section className="card"><h2 className="mb-3 font-bold">This month by mode</h2>{!d.byMode.length ? <p className="text-sm text-slate-500">Nothing collected yet.</p> : <ul className="space-y-2 text-sm">{d.byMode.map((m: any) => <li key={m.mode} className="flex justify-between"><span>{MODE[m.mode]}</span><b>{inr(m.amount)}</b></li>)}</ul>}</section>
          <section className="card"><div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Most overdue</h2><Link href="/admin/fees/reports" className="text-xs font-semibold text-brand-600">All →</Link></div>{!d.topOverdue.length ? <p className="text-sm text-emerald-600">No overdue fees 🎉</p> : <ul className="space-y-2 text-sm">{d.topOverdue.map((x: any) => <li key={x.user_id} className="flex justify-between gap-2"><Link href={`/admin/fees/student/${x.user_id}`} className="truncate font-semibold hover:underline">{x.name}</Link><b className="shrink-0 text-red-600">{inr(x.overdue)}</b></li>)}</ul>}</section>
        </div>
      </div>
      </>}
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { api, fmtDate, useApi } from "@/lib/client";
import { inr } from "@/lib/fees";
import { F, Loading, Modal, Notice, PageHead, useToast } from "@/components/admin/ui";

const MODES: [string, string][] = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["bank", "Bank transfer"], ["cheque", "Cheque"], ["online", "Online"]];
const ST: Record<string, string> = { paid: "bg-emerald-100 text-emerald-700", partial: "bg-sky-100 text-sky-700", pending: "bg-slate-100 text-slate-600", overdue: "bg-red-100 text-red-700" };
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function StudentFees() {
  const { id } = useParams<{ id: string }>(); const router = useRouter();
  const { data: d, loading, reload } = useApi<any>(`/api/admin/fees/student/${id}`);
  const { toast, show } = useToast();
  const [pay, setPay] = useState({ amount: "", paid_on: today(), mode: "cash", reference: "", note: "", kind: "payment" });
  const [busy, setBusy] = useState(false);
  const [due, setDue] = useState<{ label: string; amount: string; due_date: string; note: string; discount: boolean } | null>(null);
  const [cancel, setCancel] = useState<{ payment_id: number; receipt_no: string; reason: string } | null>(null);

  // pre-fill the amount with what is due next (or the whole balance)
  useEffect(() => { if (d?.ledger) setPay((p) => ({ ...p, amount: p.amount || (d.ledger.nextDue ? String(d.ledger.nextDue.balance) : d.ledger.balance > 0 ? String(d.ledger.balance) : "") })); }, [d]);

  if (loading || !d) return <Loading />;
  if (!d.success) return <p className="card text-sm text-red-600">{d.message}</p>;
  const s = d.student, L = d.ledger; const isStaff = d.role === "staff";      // office staff collect and view; charges, discounts, refunds and cancelling are for the finance admin

  async function collect(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await api<{ payment_id: number }>("/api/admin/fees/payments", "POST", { ...pay, user_id: Number(id) });
    setBusy(false);
    if (!r.success) return show("error", r.message ?? "Failed");
    router.push(`/admin/fees/receipt/${r.payment_id}`);
  }
  async function addDue(e: React.FormEvent) {
    e.preventDefault();
    const amt = Math.abs(Number(due!.amount)) * (due!.discount ? -1 : 1);
    const r = await api("/api/admin/fees/dues", "POST", { user_id: Number(id), label: due!.label, amount: amt, due_date: due!.due_date || null, note: due!.note });
    if (!r.success) return show("error", r.message ?? "Failed");
    setDue(null); show("ok", "Added"); reload();
  }
  async function removeDue(x: any) { if (!confirm(`Remove “${x.label}” (${inr(x.amount)}) from this student?`)) return; const r = await api(`/api/admin/fees/dues?id=${x.due_id}`, "DELETE"); r.success ? (show("ok", "Removed"), reload()) : show("error", r.message ?? "Failed"); }
  async function doCancel(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/fees/payments", "PUT", { payment_id: cancel!.payment_id, reason: cancel!.reason });
    if (!r.success) return show("error", r.message ?? "Failed");
    setCancel(null); show("ok", "Payment cancelled"); reload();
  }

  return (
    <>
      <PageHead title={s.name} sub={`${s.std_id ?? ""} · ${[s.class_name, s.batch].filter(Boolean).join(" · ")}${s.active_status ? "" : " · INACTIVE"}`}>
        <Link href="/admin/fees" className="btn-ghost">← Find another student</Link>
        {s.mobile && <a href={`tel:${s.mobile}`} className="btn-ghost">📞 {s.mobile}</a>}
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[["Total fee", inr(L.charges), "text-ink"], ["Discount", L.discounts ? "−" + inr(L.discounts) : "—", "text-sky-600"], ["Paid", inr(L.netPaid), "text-emerald-600"],
          [L.balance < 0 ? "Advance" : "Balance", inr(Math.abs(L.balance)), L.balance > 0 ? "text-amber-600" : "text-emerald-600"], ["Overdue", L.overdue ? inr(L.overdue) : "—", L.overdue ? "text-red-600" : "text-slate-400"]].map(([k, v, t]) => (
          <div key={k} className="card !p-4"><div className={`text-2xl font-extrabold ${t}`}>{v}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</div></div>))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Fee schedule</h2>{!isStaff && <button className="btn-ghost !py-1.5" onClick={() => setDue({ label: "", amount: "", due_date: "", note: "", discount: false })}>+ Charge / discount</button>}</div>
          {!L.rows.length && !L.discounts ? <p className="text-sm text-slate-500">No fee has been assigned yet.{isStaff ? " The finance admin assigns the fee plan." : <> Assign a plan from <Link href="/admin/fees/plans" className="font-semibold text-brand-600 underline">Fee plans</Link> or add a charge.</>}</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-400"><tr><th className="py-2 text-left">Instalment</th><th className="text-left">Due</th><th className="text-right">Amount</th><th className="text-right">Paid</th><th className="text-right">Balance</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">{L.rows.map((r: any) => (
                <tr key={r.due_id}><td className="py-2.5 font-semibold">{r.label}<span className={`chip ml-2 ${ST[r.status]}`}>{r.status}</span></td><td className="text-xs text-slate-500">{r.due_date ? fmtDate(r.due_date) : "—"}</td><td className="text-right">{inr(r.amount)}</td><td className="text-right text-emerald-600">{inr(r.paid)}</td><td className={`text-right font-bold ${r.balance > 0 ? "text-amber-600" : "text-slate-300"}`}>{inr(r.balance)}</td><td className="text-right"><button className="px-2 text-xs text-slate-300 hover:text-red-500" onClick={() => removeDue(r)} aria-label="Remove">✕</button></td></tr>))}</tbody></table></div>)}
          {L.discounts > 0 && <p className="mt-3 text-xs text-sky-700">Discounts / scholarships totalling {inr(L.discounts)} have been applied to the oldest instalments first.</p>}
        </section>

        <section className="card lg:col-span-2">
          <h2 className="mb-3 font-bold">{pay.kind === "refund" ? "Record a refund" : "Collect payment"}</h2>
          <form onSubmit={collect} className="space-y-3">
            <div className="grid grid-cols-2 gap-3"><F label="Amount (₹)"><input type="number" min="1" step="0.01" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></F><F label="Date"><input type="date" max={today()} value={pay.paid_on} onChange={(e) => setPay({ ...pay, paid_on: e.target.value })} /></F></div>
            <div className="flex flex-wrap gap-2">{MODES.map(([k, l]) => <button key={k} type="button" onClick={() => setPay({ ...pay, mode: k })} className={`chip !px-3 !py-1.5 ${pay.mode === k ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l}</button>)}</div>
            {pay.mode !== "cash" && <F label={pay.mode === "cheque" ? "Cheque number" : "Reference / transaction ID"}><input required={pay.mode === "cheque"} value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></F>}
            <F label={pay.kind === "refund" ? "Reason for refund" : "Note (optional)"}><input required={pay.kind === "refund"} value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></F>
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : pay.kind === "refund" ? "Record refund" : "Collect & show receipt"}</button>
            {!isStaff && <button type="button" className="w-full text-xs text-slate-400 hover:text-slate-600" onClick={() => setPay({ ...pay, kind: pay.kind === "refund" ? "payment" : "refund", amount: "" })}>{pay.kind === "refund" ? "← back to collecting" : "Need to refund money instead?"}</button>}
          </form>
        </section>
      </div>

      <section className="card mt-6 !p-0 overflow-x-auto">
        <h2 className="px-5 pt-5 font-bold">Payment history</h2>
        {!d.payments.length ? <p className="p-5 text-sm text-slate-500">No payments recorded.</p> : (
          <table className="mt-3 w-full text-sm"><thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><tr><th className="px-5 py-2.5 text-left">Receipt</th><th className="text-left">Date</th><th className="text-left">Mode</th><th className="text-right">Amount</th><th className="px-4 text-left">Collected by</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-100">{d.payments.map((p: any) => (
              <tr key={p.payment_id} className={p.status === "cancelled" ? "bg-slate-50 text-slate-400 line-through decoration-slate-300" : ""}>
                <td className="px-5 py-2.5"><Link href={`/admin/fees/receipt/${p.payment_id}`} className="font-mono text-xs font-semibold text-brand-600 no-underline hover:underline">{p.receipt_no}</Link>{p.kind === "refund" && <span className="chip ml-2 bg-red-100 text-red-700 no-underline">refund</span>}</td>
                <td className="text-xs">{fmtDate(p.paid_on)}</td><td className="text-xs capitalize">{p.mode}{p.reference ? ` · ${p.reference}` : ""}</td>
                <td className="text-right font-bold">{p.kind === "refund" ? "−" : ""}{inr(p.amount)}</td><td className="px-4 text-xs">{p.collected_by_name}</td>
                <td className="pr-4 text-right no-underline">{p.status === "cancelled" ? <span className="text-[11px] text-red-400 no-underline" title={p.cancelled_reason}>cancelled: {p.cancelled_reason}</span> : isStaff ? null : <button className="text-xs font-semibold text-red-500 hover:underline" onClick={() => setCancel({ payment_id: p.payment_id, receipt_no: p.receipt_no, reason: "" })}>Cancel</button>}</td></tr>))}</tbody></table>)}
      </section>

      {due && (
        <Modal title="Add a charge or discount" onClose={() => setDue(null)}>
          <form onSubmit={addDue} className="space-y-4">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">{[[false, "Extra charge"], [true, "Discount / scholarship"]].map(([v, l]) => <button key={String(l)} type="button" onClick={() => setDue({ ...due, discount: v as boolean })} className={`rounded-lg px-3.5 py-1.5 ${due.discount === v ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{l as string}</button>)}</div>
            <F label="Name"><input required value={due.label} onChange={(e) => setDue({ ...due, label: e.target.value })} placeholder={due.discount ? "e.g. Merit scholarship" : "e.g. Study material"} /></F>
            <div className="grid grid-cols-2 gap-3"><F label="Amount (₹)"><input required type="number" min="1" step="0.01" value={due.amount} onChange={(e) => setDue({ ...due, amount: e.target.value })} /></F>{!due.discount && <F label="Due date"><input type="date" value={due.due_date} onChange={(e) => setDue({ ...due, due_date: e.target.value })} /></F>}</div>
            <F label="Note"><input value={due.note} onChange={(e) => setDue({ ...due, note: e.target.value })} /></F>
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setDue(null)}>Cancel</button><button className="btn-primary">Add</button></div>
          </form>
        </Modal>)}
      {cancel && (
        <Modal title={`Cancel receipt ${cancel.receipt_no}`} onClose={() => setCancel(null)}>
          <form onSubmit={doCancel} className="space-y-4">
            <Notice kind="info">The receipt number stays on file marked “cancelled”. If money was actually received, record a fresh payment afterwards.</Notice>
            <F label="Reason (required)"><input required minLength={5} value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} placeholder="e.g. entered twice / wrong student" /></F>
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setCancel(null)}>Keep it</button><button className="btn-primary !bg-red-600 hover:!bg-red-700">Cancel payment</button></div>
          </form>
        </Modal>)}
    </>
  );
}

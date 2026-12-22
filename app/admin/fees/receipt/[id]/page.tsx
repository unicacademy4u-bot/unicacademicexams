"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { fmtDate, useApi } from "@/lib/client";
import { amountInWords, inr } from "@/lib/fees";
import { SITE } from "@/lib/site";
import { Loading } from "@/components/admin/ui";

const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", card: "Card", bank: "Bank transfer", cheque: "Cheque", online: "Online" };

export default function Receipt() {
  const { id } = useParams<{ id: string }>();
  const { data: d, loading } = useApi<any>(`/api/admin/fees/payments?id=${id}`);
  if (loading || !d) return <Loading />;
  if (!d.success) return <p className="card text-sm text-red-600">{d.message}</p>;
  const p = d.payment, s = d.student, L = d.ledger, cancelled = p.status === "cancelled", refund = p.kind === "refund";
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <button className="btn-primary" onClick={() => window.print()}>Print receipt</button>
        <Link href={`/admin/fees/student/${p.user_id}`} className="btn-ghost">← Student ledger</Link>
        <Link href="/admin/fees" className="btn-ghost">New collection</Link>
      </div>
      <div className="relative overflow-hidden rounded-2xl bg-white p-8 shadow-card ring-1 ring-slate-200 print:shadow-none print:ring-0">
        {cancelled && <div className="pointer-events-none absolute inset-0 grid place-items-center"><span className="-rotate-12 rounded-xl border-8 border-red-300 px-8 py-2 text-6xl font-black tracking-widest text-red-300">CANCELLED</span></div>}
        <div className="flex items-start justify-between gap-4 border-b-2 border-navy-900 pb-4">
          <div className="flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-xl bg-gold-400 text-xl font-black text-navy-900">U</span><div><div className="text-lg font-extrabold tracking-wide">UNIC ACADEMY</div><div className="text-[11px] font-bold tracking-wider text-slate-500">{SITE.tagline}</div><div className="text-[11px] text-slate-500">{SITE.contact.place} · {SITE.contact.phone}</div></div></div>
          <div className="text-right"><div className="text-xs font-bold uppercase tracking-widest text-slate-400">{refund ? "Refund voucher" : "Fee receipt"}</div><div className="font-mono text-lg font-extrabold">{p.receipt_no}</div><div className="text-xs text-slate-500">Date: {fmtDate(p.paid_on)}</div></div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <div><dt className="text-[11px] font-semibold uppercase text-slate-400">{refund ? "Refunded to" : "Received from"}</dt><dd className="font-bold">{s.name}</dd></div>
          <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Student ID</dt><dd className="font-bold">{s.std_id}</dd></div>
          <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Class</dt><dd>{s.class_name || "—"}</dd></div>
          <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Parent / guardian</dt><dd>{s.guardian_name || "—"}</dd></div>
          <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Payment mode</dt><dd>{MODE[p.mode]}{p.reference ? ` · ${p.reference}` : ""}</dd></div>
          {p.note && <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Note</dt><dd>{p.note}</dd></div>}
        </dl>
        <div className="mt-6 rounded-xl bg-slate-50 p-5 print:bg-white print:ring-1 print:ring-slate-200">
          <div className="flex items-baseline justify-between"><span className="text-sm font-semibold text-slate-600">{refund ? "Amount refunded" : "Amount received"}</span><span className="text-3xl font-extrabold">{inr(p.amount)}</span></div>
          <p className="mt-2 text-xs italic text-slate-500">{amountInWords(p.amount)}</p>
        </div>
        {!cancelled && <div className="mt-4 flex justify-between text-sm"><span className="text-slate-500">Balance after this receipt (as on today)</span><b className={L.balance > 0 ? "text-amber-600" : "text-emerald-600"}>{L.balance > 0 ? inr(L.balance) + " due" : L.balance < 0 ? inr(-L.balance) + " advance" : "Fully paid"}</b></div>}
        {cancelled && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Cancelled on {fmtDate(p.cancelled_at)} by {p.cancelled_by}: {p.cancelled_reason}</p>}
        <div className="mt-12 flex items-end justify-between text-xs text-slate-500"><span>Collected by: <b className="text-ink">{p.collected_by_name}</b></span><span className="border-t border-slate-400 pt-1">Authorised signature</span></div>
        <p className="mt-6 text-center text-[10px] text-slate-400">This is a computer-generated receipt. Fees once paid are not refundable except as per academy policy.</p>
      </div>
    </div>
  );
}

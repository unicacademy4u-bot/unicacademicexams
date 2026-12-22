import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { financialYearStart } from "@/lib/fees";
import { IST_TODAY, ledgersFor, usersByIds } from "@/lib/feesdb";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Finance dashboard: collection today / this month / this financial year, what is outstanding and overdue, and the latest receipts. */
export const GET = () => safe(async () => {
  const g = await guard("fsadmin", "staff"); if (g.error) return g.error;
  if (g.user.role === "staff") return ok({ staff: true });                 // office staff collect fees but never see the totals
  const today = IST_TODAY(), month = today.slice(0, 7) + "-01", fy = financialYearStart(today);
  const [pays, ledgers] = await Promise.all([
    hasura<{ fee_payments: { payment_id: number; receipt_no: string; user_id: number; amount: number; kind: string; mode: string; paid_on: string; collected_by_name: string | null }[] }>(
      `query($f:date!){ fee_payments(where:{status:{_eq:"received"}, paid_on:{_gte:$f}}, order_by:[{paid_on:desc},{payment_id:desc}]){ payment_id receipt_no user_id amount kind mode paid_on collected_by_name } }`, { f: fy }),
    ledgersFor(),
  ]);
  const net = (list: typeof pays.fee_payments) => list.reduce((s, p) => s + (p.kind === "refund" ? -1 : 1) * Math.round(Number(p.amount) * 100), 0) / 100;
  const inMonth = pays.fee_payments.filter((p) => p.paid_on >= month);
  const byMode: Record<string, number> = {};
  inMonth.forEach((p) => { byMode[p.mode] = (byMode[p.mode] ?? 0) + (p.kind === "refund" ? -1 : 1) * Number(p.amount); });

  let outstanding = 0, overdue = 0, owing = 0, late = 0;
  const lateList: { user_id: number; overdue: number }[] = [];
  for (const [uid, l] of ledgers) {
    if (l.balance > 0) { outstanding += l.balance; owing++; }
    if (l.overdue > 0) { overdue += l.overdue; late++; lateList.push({ user_id: uid, overdue: l.overdue }); }
  }
  lateList.sort((a, b) => b.overdue - a.overdue);
  const recent = pays.fee_payments.slice(0, 10);
  const names = await usersByIds([...new Set([...recent.map((p) => p.user_id), ...lateList.slice(0, 5).map((x) => x.user_id)])]);
  return ok({
    collected: { today: net(pays.fee_payments.filter((p) => p.paid_on === today)), month: net(inMonth), year: net(pays.fee_payments) },
    outstanding: Math.round(outstanding * 100) / 100, overdue: Math.round(overdue * 100) / 100, studentsOwing: owing, studentsOverdue: late,
    byMode: Object.entries(byMode).map(([mode, amount]) => ({ mode, amount: Math.round(amount * 100) / 100 })).sort((a, b) => b.amount - a.amount),
    recent: recent.map((p) => ({ ...p, amount: Number(p.amount), name: names.get(p.user_id)?.name ?? "—", std_id: names.get(p.user_id)?.std_id ?? "" })),
    topOverdue: lateList.slice(0, 5).map((x) => ({ ...x, name: names.get(x.user_id)?.name ?? "—", std_id: names.get(x.user_id)?.std_id ?? "" })),
    fyStart: fy,
  });
});

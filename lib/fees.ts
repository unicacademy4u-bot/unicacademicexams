/**
 * Fee accounting — pure functions (work in whole paise so rupee totals never drift).
 * Charges are positive dues; discounts / scholarships are NEGATIVE dues. Payments and refunds are separate records.
 * Payments are applied to the OLDEST charge first.
 */
export type Due = { due_id: number; label: string; amount: number | string; due_date: string | null; plan_id?: number | null; note?: string | null };
export type Pay = { payment_id?: number; amount: number | string; kind: "payment" | "refund"; status: "received" | "cancelled"; paid_on?: string };

const paise = (n: number | string) => Math.round(Number(n) * 100);
const rupees = (p: number) => p / 100;

export type LedgerRow = { due_id: number; label: string; due_date: string | null; amount: number; paid: number; balance: number; status: "paid" | "partial" | "pending" | "overdue"; plan_id?: number | null; note?: string | null };
export type Ledger = {
  charges: number; discounts: number; netDue: number; received: number; refunded: number; netPaid: number;
  balance: number;        // > 0 : the student still owes this · < 0 : paid in advance
  overdue: number; advance: number; nextDue: { label: string; due_date: string | null; balance: number } | null; rows: LedgerRow[];
};

export function buildLedger(dues: Due[], pays: Pay[], today: string): Ledger {
  const charges = dues.filter((d) => paise(d.amount) > 0).sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.due_id - b.due_id);
  const discounts = dues.filter((d) => paise(d.amount) < 0).reduce((s, d) => s + -paise(d.amount), 0);
  const live = pays.filter((p) => p.status === "received");
  const received = live.filter((p) => p.kind === "payment").reduce((s, p) => s + paise(p.amount), 0);
  const refunded = live.filter((p) => p.kind === "refund").reduce((s, p) => s + paise(p.amount), 0);
  const totalCharges = charges.reduce((s, d) => s + paise(d.amount), 0);
  const netPaid = received - refunded, netDue = totalCharges - discounts;

  let pool = discounts + netPaid;                 // money (and waivers) available to settle the oldest charges first
  let overdue = 0;
  const rows: LedgerRow[] = charges.map((d) => {
    const amt = paise(d.amount), applied = Math.max(0, Math.min(amt, pool)); pool -= applied;
    const bal = amt - applied, late = bal > 0 && !!d.due_date && d.due_date < today;
    if (late) overdue += bal;
    return { due_id: d.due_id, label: d.label, due_date: d.due_date, amount: rupees(amt), paid: rupees(applied), balance: rupees(bal), plan_id: d.plan_id, note: d.note,
      status: bal === 0 ? "paid" : late ? "overdue" : applied > 0 ? "partial" : "pending" };
  });
  const next = rows.find((r) => r.balance > 0) ?? null;
  return {
    charges: rupees(totalCharges), discounts: rupees(discounts), netDue: rupees(netDue), received: rupees(received), refunded: rupees(refunded), netPaid: rupees(netPaid),
    balance: rupees(netDue - netPaid), overdue: rupees(overdue), advance: rupees(Math.max(0, pool)),
    nextDue: next ? { label: next.label, due_date: next.due_date, balance: next.balance } : null, rows,
  };
}

export const inr = (n: number) => "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** 12345.5 → "Twelve Thousand Three Hundred Forty Five Rupees and Fifty Paise Only" (Indian numbering: lakh, crore) */
export function amountInWords(amount: number): string {
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (n: number) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : ""));
  const three = (n: number) => (n >= 100 ? ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + two(n % 100) : "") : two(n));
  const total = Math.round(amount * 100), r = Math.floor(total / 100), p = total % 100;
  if (r === 0 && p === 0) return "Zero Rupees Only";
  const parts: string[] = []; let n = r;
  const crore = Math.floor(n / 10000000); n %= 10000000; const lakh = Math.floor(n / 100000); n %= 100000; const thou = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(three(crore) + " Crore"); if (lakh) parts.push(two(lakh) + " Lakh"); if (thou) parts.push(two(thou) + " Thousand"); if (n) parts.push(three(n));
  return (r ? parts.join(" ") + " Rupees" : "") + (r && p ? " and " : "") + (p ? two(p) + " Paise" : "") + " Only";
}

/** India's financial year runs April → March. */
export function financialYearStart(todayIso: string): string {
  const y = Number(todayIso.slice(0, 4)), m = Number(todayIso.slice(5, 7));
  return `${m >= 4 ? y : y - 1}-04-01`;
}

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { buildLedger } from "@/lib/fees";
import { IST_TODAY, MODES, usersByIds } from "@/lib/feesdb";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";
const COLS = "payment_id receipt_no user_id kind amount paid_on mode reference note collected_by_name status cancelled_reason cancelled_at cancelled_by created_at";

async function balanceOf(userId: number) {
  const [d, p] = await Promise.all([
    hasura<{ fee_dues: any[] }>(`query($u:Int!){ fee_dues(where:{user_id:{_eq:$u}}){ due_id label amount due_date } }`, { u: userId }),
    hasura<{ fee_payments: any[] }>(`query($u:Int!){ fee_payments(where:{user_id:{_eq:$u}}){ amount kind status } }`, { u: userId }),
  ]);
  return buildLedger(d.fee_dues, p.fee_payments, IST_TODAY());
}

/** GET ?id=  → one receipt (with the student's current balance)   ·   GET ?from=&to=&mode= → payments in a period */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("fsadmin", "staff"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  if (g.user.role === "staff" && !u.get("id")) return fail("Only the finance admin can see the list of all payments", 403);   // staff see one receipt at a time
  if (u.get("id")) {
    const p = (await hasura<{ fee_payments_by_pk: any }>(`query($id:Int!){ fee_payments_by_pk(payment_id:$id){ ${COLS} } }`, { id: Number(u.get("id")) })).fee_payments_by_pk;
    if (!p) return fail("Receipt not found", 404);
    const user = (await usersByIds([p.user_id])).get(p.user_id);
    const full = (await hasura<{ user_student_by_pk: { email_id: string; guardian_name: string | null } }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ email_id guardian_name } }`, { id: p.user_id })).user_student_by_pk;
    return ok({ payment: { ...p, amount: Number(p.amount) }, student: { ...user, ...full }, ledger: await balanceOf(p.user_id) });
  }
  const today = IST_TODAY();
  const from = u.get("from") || today.slice(0, 7) + "-01", to = u.get("to") || today;
  const where: Record<string, unknown> = { paid_on: { _gte: from, _lte: to } };
  if (u.get("mode") && (MODES as readonly string[]).includes(u.get("mode")!)) where.mode = { _eq: u.get("mode") };
  const d = await hasura<{ fee_payments: any[] }>(`query($w:fee_payments_bool_exp){ fee_payments(where:$w, order_by:[{paid_on:desc},{payment_id:desc}], limit:2000){ ${COLS} } }`, { w: where });
  const names = await usersByIds([...new Set(d.fee_payments.map((p) => p.user_id))]);
  return ok({ from, to, payments: d.fee_payments.map((p) => ({ ...p, amount: Number(p.amount), name: names.get(p.user_id)?.name ?? "—", std_id: names.get(p.user_id)?.std_id ?? "", class_name: names.get(p.user_id)?.class_name ?? "" })) });
});

/** Record a payment (or a refund). Returns the receipt number. */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("fsadmin", "staff"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (g.user.role === "staff" && b.kind === "refund") return fail("Refunds are recorded by the finance admin", 403);
  const userId = Number(b.user_id), amount = Math.round(Number(b.amount) * 100) / 100, kind = b.kind === "refund" ? "refund" : "payment";
  if (!userId) return fail("Choose a student");
  if (!(amount > 0) || amount > 10_000_000) return fail("Enter a valid amount");
  if (!(MODES as readonly string[]).includes(b.mode)) return fail("Choose how it was paid (cash, UPI, card, bank, cheque or online)");
  const today = IST_TODAY(), paidOn = String(b.paid_on || today);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || paidOn > today) return fail("The payment date can't be in the future");
  const ref = String(b.reference ?? "").trim().slice(0, 100) || null, note = String(b.note ?? "").trim().slice(0, 300) || null;
  if (b.mode === "cheque" && !ref) return fail("Enter the cheque number");
  if (kind === "refund" && !note) return fail("Say why this is being refunded");
  const stu = (await usersByIds([userId])).get(userId);
  if (!stu) return fail("Student not found", 404);

  // a double-click or a repeated submit must not record the same money twice
  const recent = await hasura<{ fee_payments: { payment_id: number; receipt_no: string }[] }>(
    `query($u:Int!,$a:numeric!,$m:String!,$k:String!,$t:timestamptz!){ fee_payments(where:{user_id:{_eq:$u}, amount:{_eq:$a}, mode:{_eq:$m}, kind:{_eq:$k}, status:{_eq:"received"}, created_at:{_gte:$t}}, limit:1){ payment_id receipt_no } }`,
    { u: userId, a: amount, m: b.mode, k: kind, t: new Date(Date.now() - 60_000).toISOString() });
  if (recent.fee_payments.length) return fail(`The same amount was just recorded (receipt ${recent.fee_payments[0].receipt_no}). Check the ledger before entering it again.`, 409);

  const d = await hasura<{ insert_fee_payments_one: { payment_id: number; receipt_no: string } }>(
    `mutation($o:fee_payments_insert_input!){ insert_fee_payments_one(object:$o){ payment_id receipt_no } }`,
    { o: { user_id: userId, kind, amount, paid_on: paidOn, mode: b.mode, reference: ref, note, collected_by_id: g.user.id, collected_by_name: g.user.name } });
  const led = await balanceOf(userId);
  await audit(g.user, kind === "refund" ? "fee.refund" : "fee.payment", "student", userId, { receipt: d.insert_fee_payments_one.receipt_no, amount, mode: b.mode, student: stu.name });
  return ok({ payment_id: d.insert_fee_payments_one.payment_id, receipt_no: d.insert_fee_payments_one.receipt_no, balance: led.balance, advance: led.advance });
});

/** Cancel a payment (never deleted — the receipt number stays on file with the reason). */
export const PUT = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const { payment_id, reason } = await req.json().catch(() => ({}));
  if (!payment_id || String(reason ?? "").trim().length < 5) return fail("Write the reason for cancelling (at least 5 letters)");
  const p = (await hasura<{ fee_payments_by_pk: { status: string; receipt_no: string; amount: number; user_id: number } | null }>(`query($id:Int!){ fee_payments_by_pk(payment_id:$id){ status receipt_no amount user_id } }`, { id: Number(payment_id) })).fee_payments_by_pk;
  if (!p) return fail("Payment not found", 404);
  if (p.status === "cancelled") return fail("This payment is already cancelled", 409);
  await hasura(`mutation($id:Int!,$r:String!,$by:String!){ update_fee_payments_by_pk(pk_columns:{payment_id:$id}, _set:{status:"cancelled", cancelled_reason:$r, cancelled_by:$by, cancelled_at:"now()"}){ payment_id } }`, { id: Number(payment_id), r: String(reason).trim().slice(0, 300), by: g.user.name });
  await audit(g.user, "fee.payment_cancel", "student", p.user_id, { receipt: p.receipt_no, amount: Number(p.amount), reason: String(reason).trim() });
  return ok();
});

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { buildLedger } from "@/lib/fees";
import { IST_TODAY } from "@/lib/feesdb";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** One student's fee ledger: charges (with paid / pending / overdue), discounts, every payment, and the totals. */
export const GET = (_: Request, { params }: { params: { id: string } }) => safe(async () => {
  const g = await guard("fsadmin", "staff"); if (g.error) return g.error;
  const id = Number(params.id);
  const [u, dues, pays] = await Promise.all([
    hasura<{ user_student_by_pk: any }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ user_id name std_id email_id mobile class_name guardian_name guardian_mobile batch_id programme_id active_status } }`, { id }),
    hasura<{ fee_dues: any[] }>(`query($u:Int!){ fee_dues(where:{user_id:{_eq:$u}}, order_by:[{due_date:asc_nulls_last},{due_id:asc}]){ due_id label amount due_date note plan_id created_by created_at } }`, { u: id }),
    hasura<{ fee_payments: any[] }>(`query($u:Int!){ fee_payments(where:{user_id:{_eq:$u}}, order_by:[{paid_on:desc},{payment_id:desc}]){ payment_id receipt_no kind amount paid_on mode reference note collected_by_name status cancelled_reason cancelled_at cancelled_by created_at } }`, { u: id }),
  ]);
  const user = u.user_student_by_pk;
  if (!user) return fail("Student not found", 404);
  const [bn, pn] = await Promise.all([
    user.batch_id ? hasura<{ batches_by_pk: { name: string } | null }>(`query($i:Int!){ batches_by_pk(batch_id:$i){ name } }`, { i: user.batch_id }) : null,
    user.programme_id ? hasura<{ programmes_by_pk: { name: string } | null }>(`query($i:Int!){ programmes_by_pk(programme_id:$i){ name } }`, { i: user.programme_id }) : null,
  ]);
  const payments = pays.fee_payments.map((p) => ({ ...p, amount: Number(p.amount) }));
  return ok({
    role: g.user.role,
    student: { ...user, ...(g.user.role === "staff" && { email_id: null }), batch: bn?.batches_by_pk?.name ?? "", programme: pn?.programmes_by_pk?.name ?? "" },
    ledger: buildLedger(dues.fee_dues, payments, IST_TODAY()),
    payments,
  });
});

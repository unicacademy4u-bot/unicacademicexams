import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Give a plan to a whole batch / programme (or chosen students): creates their instalments. Anyone who already has it is skipped. {preview:true} only counts. */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const plan = (await hasura<{ fee_plans_by_pk: { plan_id: number; name: string; installments: { label: string; amount: number; due_date: string | null }[] } | null }>(
    `query($id:Int!){ fee_plans_by_pk(plan_id:$id){ plan_id name installments } }`, { id: Number(b.plan_id) })).fee_plans_by_pk;
  if (!plan) return fail("Plan not found", 404);

  const target = Array.isArray(b.user_ids) && b.user_ids.length ? { user_id: { _in: b.user_ids.map(Number) } }
    : b.batch_id ? { batch_id: { _eq: Number(b.batch_id) } } : b.programme_id ? { programme_id: { _eq: Number(b.programme_id) } } : null;
  if (!target) return fail("Choose a batch, a programme or some students");
  const students = (await hasura<{ user_student: { user_id: number }[] }>(`query($w:user_student_bool_exp){ user_student(where:$w){ user_id } }`,
    { w: { _and: [target, { active_status: { _eq: true } }, { user_role: { _eq: "student" } }] } })).user_student.map((s) => s.user_id);
  if (!students.length) return fail("No active students match");

  const have = (await hasura<{ fee_dues: { user_id: number; label: string }[] }>(`query($p:Int!,$u:[Int!]){ fee_dues(where:{plan_id:{_eq:$p}, user_id:{_in:$u}}){ user_id label } }`, { p: plan.plan_id, u: students })).fee_dues;
  const haveKey = new Set(have.map((x) => `${x.user_id}|${x.label}`));
  const rows = students.flatMap((uid) => plan.installments.filter((i) => !haveKey.has(`${uid}|${i.label}`)).map((i) => ({ user_id: uid, plan_id: plan.plan_id, label: i.label, amount: i.amount, due_date: i.due_date, created_by: g.user.name })));
  const already = students.filter((uid) => plan.installments.every((i) => haveKey.has(`${uid}|${i.label}`))).length;
  if (b.preview) return ok({ students: students.length, willCreate: rows.length, alreadyHave: already });
  for (let i = 0; i < rows.length; i += 200) await hasura(`mutation($o:[fee_dues_insert_input!]!){ insert_fee_dues(objects:$o){ affected_rows } }`, { o: rows.slice(i, i + 200) });
  await audit(g.user, "fee.plan_assign", "plan", plan.plan_id, { plan: plan.name, students: students.length, created: rows.length });
  return ok({ students: students.length, created: rows.length, alreadyHave: already });
});

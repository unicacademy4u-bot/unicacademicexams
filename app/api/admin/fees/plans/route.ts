import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

type Inst = { label: string; amount: number; due_date: string | null };
function cleanInstallments(v: unknown): Inst[] | string {
  if (!Array.isArray(v) || !v.length) return "Add at least one instalment";
  const out: Inst[] = [];
  for (const [i, x] of v.entries()) {
    const label = String(x?.label ?? "").trim().slice(0, 150), amount = Math.round(Number(x?.amount) * 100) / 100;
    if (!label || !(amount > 0)) return `Instalment ${i + 1} needs a name and an amount above zero`;
    if (x?.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(x.due_date)) return `Instalment ${i + 1} has an invalid date`;
    out.push({ label, amount, due_date: x?.due_date || null });
  }
  if (new Set(out.map((x) => x.label.toLowerCase())).size !== out.length) return "Instalment names must be different from each other";
  return out;
}

export const GET = () => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const d = await hasura<{ fee_plans: any[]; fee_dues: { plan_id: number; user_id: number }[] }>(
    `{ fee_plans(order_by:[{active:desc},{plan_id:desc}]){ plan_id name programme_id batch_id year_id installments total_amount description active created_by }
       fee_dues(where:{plan_id:{_is_null:false}}){ plan_id user_id } }`);
  const students = new Map<number, Set<number>>(); d.fee_dues.forEach((x) => students.set(x.plan_id, (students.get(x.plan_id) ?? new Set()).add(x.user_id)));
  return ok({ plans: d.fee_plans.map((p) => ({ ...p, total_amount: Number(p.total_amount), assigned: students.get(p.plan_id)?.size ?? 0 })) });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!String(b.name ?? "").trim()) return fail("Give the plan a name");
  const inst = cleanInstallments(b.installments); if (typeof inst === "string") return fail(inst);
  const o = { name: String(b.name).trim().slice(0, 150), programme_id: num(b.programme_id), batch_id: num(b.batch_id), year_id: num(b.year_id), installments: inst,
    total_amount: inst.reduce((s, x) => s + x.amount, 0), description: String(b.description ?? "").trim() || null, active: b.active !== false, created_by: g.user.name };
  const d = await hasura<{ insert_fee_plans_one: { plan_id: number } }>(`mutation($o:fee_plans_insert_input!){ insert_fee_plans_one(object:$o){ plan_id } }`, { o });
  await audit(g.user, "fee.plan_create", "plan", d.insert_fee_plans_one.plan_id, { name: o.name, total: o.total_amount });
  return ok();
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.plan_id) return fail("plan_id is required");
  const set: Record<string, unknown> = {};
  if ("name" in b) set.name = String(b.name).trim().slice(0, 150);
  for (const k of ["programme_id", "batch_id", "year_id"]) if (k in b) set[k] = num(b[k]);
  if ("description" in b) set.description = String(b.description ?? "").trim() || null;
  if ("active" in b) set.active = !!b.active;
  if ("installments" in b) { const inst = cleanInstallments(b.installments); if (typeof inst === "string") return fail(inst); set.installments = inst; set.total_amount = inst.reduce((s, x) => s + x.amount, 0); }
  await hasura(`mutation($id:Int!,$s:fee_plans_set_input!){ update_fee_plans_by_pk(pk_columns:{plan_id:$id}, _set:$s){ plan_id } }`, { id: Number(b.plan_id), s: set });
  await audit(g.user, "fee.plan_update", "plan", b.plan_id, { fields: Object.keys(set) });
  return ok({ note: "Changing a plan does not change what students were already assigned." });
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  await hasura(`mutation($id:Int!){ delete_fee_plans_by_pk(plan_id:$id){ plan_id } }`, { id });    // students keep the dues already created from it
  await audit(g.user, "fee.plan_delete", "plan", id);
  return ok();
});

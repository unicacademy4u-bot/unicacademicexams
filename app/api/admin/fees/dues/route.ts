import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Add a charge (positive) or a discount / scholarship / waiver (negative) to one student. */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const userId = Number(b.user_id), amount = Math.round(Number(b.amount) * 100) / 100, label = String(b.label ?? "").trim().slice(0, 150);
  if (!userId || !label) return fail("Give the charge a name");
  if (!amount || Math.abs(amount) > 10_000_000) return fail("Enter an amount (use a minus sign for a discount)");
  if (b.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(b.due_date)) return fail("Invalid due date");
  await hasura(`mutation($o:fee_dues_insert_input!){ insert_fee_dues_one(object:$o){ due_id } }`, { o: { user_id: userId, label, amount, due_date: b.due_date || null, note: String(b.note ?? "").trim().slice(0, 300) || null, created_by: g.user.name } });
  await audit(g.user, amount < 0 ? "fee.discount" : "fee.charge", "student", userId, { label, amount });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  const d = (await hasura<{ fee_dues_by_pk: { user_id: number; label: string; amount: number } | null }>(`query($id:Int!){ fee_dues_by_pk(due_id:$id){ user_id label amount } }`, { id })).fee_dues_by_pk;
  if (!d) return fail("Not found", 404);
  await hasura(`mutation($id:Int!){ delete_fee_dues_by_pk(due_id:$id){ due_id } }`, { id });
  await audit(g.user, "fee.due_remove", "student", d.user_id, { label: d.label, amount: Number(d.amount) });
  return ok();
});

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const q = new URL(req.url).searchParams.get("q")?.trim();
  // finance entries (fee.*) are visible to the finance admin only, so they are left out here
  const search = q ? { _or: [{ action: { _ilike: `%${q}%` } }, { user_name: { _ilike: `%${q}%` } }, { entity_id: { _ilike: `%${q}%` } }] } : {};
  const where = { _and: [{ action: { _nlike: "fee.%" } }, search] };
  const d = await hasura<{ audit_log: any[] }>(`query($w:audit_log_bool_exp){ audit_log(where:$w, order_by:{created_at:desc}, limit:300){ id user_name action entity entity_id details created_at } }`, { w: where });
  return ok({ entries: d.audit_log });
});

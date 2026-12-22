import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Finance activity log (payments, cancellations, discounts, plans). Only the finance admin sees these entries. */
export const GET = () => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const d = await hasura<{ audit_log: any[] }>(`{ audit_log(where:{action:{_like:"fee.%"}}, order_by:{created_at:desc}, limit:300){ id user_name action entity entity_id details created_at } }`);
  return ok({ entries: d.audit_log });
});

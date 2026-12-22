import "server-only";
import { hasura } from "@/lib/hasura";
import type { User } from "@/lib/auth";

/** Record who did what. Never blocks or fails the request it is called from. */
export async function audit(user: Pick<User, "id" | "name">, action: string, entity?: string, entityId?: string | number, details?: Record<string, unknown>) {
  try {
    await hasura(`mutation($o:audit_log_insert_input!){ insert_audit_log_one(object:$o){ id } }`,
      { o: { user_id: user.id, user_name: user.name, action, entity: entity ?? null, entity_id: entityId === undefined ? null : String(entityId), details: details ?? null } });
  } catch (e) { console.error("audit", e); }
}

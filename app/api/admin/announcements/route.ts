import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num, pick } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";
const WRITABLE = ["title", "body", "programme_id", "batch_id", "pinned", "publish_at", "expires_at"];

/** Notice board. Staff read; faculty can post for their batches; only the author or an admin can change/delete. */
export const GET = () => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const d = await hasura<{ announcements: any[] }>(`{ announcements(order_by:[{pinned:desc},{publish_at:desc}], limit:200){ id title body programme_id batch_id pinned publish_at expires_at created_by created_by_id } }`);
  return ok({ announcements: d.announcements, me: g.user.id, role: g.user.role });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const o = pick(await req.json().catch(() => ({})), WRITABLE) as Record<string, any>;
  if (!o.title?.trim() || !o.body?.trim()) return fail("Title and message are required");
  o.programme_id = num(o.programme_id); o.batch_id = num(o.batch_id);
  if (o.batch_id) { const b = await hasura<{ batches_by_pk: { programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ programme_id } }`, { id: o.batch_id }); if (b.batches_by_pk) o.programme_id = b.batches_by_pk.programme_id; }
  if (g.user.role === "faculty" && !o.batch_id && !o.programme_id) return fail("Choose the programme or batch this notice is for");
  if (!o.publish_at) delete o.publish_at;
  o.created_by = g.user.name; o.created_by_id = g.user.id;
  const d = await hasura<{ insert_announcements_one: { id: number } }>(`mutation($o:announcements_insert_input!){ insert_announcements_one(object:$o){ id } }`, { o });
  await audit(g.user, "announcement.create", "announcement", d.insert_announcements_one.id, { title: o.title });
  return ok();
});

async function mine(userId: number, role: string, id: number) {
  const a = (await hasura<{ announcements_by_pk: { created_by_id: number | null } | null }>(`query($id:Int!){ announcements_by_pk(id:$id){ created_by_id } }`, { id })).announcements_by_pk;
  return !!a && (role === "admin" || a.created_by_id === userId);
}

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.id || !(await mine(g.user.id, g.user.role, Number(b.id)))) return fail("You can only change your own notices", 403);
  const set = pick(b, WRITABLE) as Record<string, any>;
  if ("programme_id" in set) set.programme_id = num(set.programme_id);
  if ("batch_id" in set) set.batch_id = num(set.batch_id);
  await hasura(`mutation($id:Int!,$s:announcements_set_input!){ update_announcements_by_pk(pk_columns:{id:$id}, _set:$s){ id } }`, { id: Number(b.id), s: set });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id || !(await mine(g.user.id, g.user.role, id))) return fail("You can only delete your own notices", 403);
  await hasura(`mutation($id:Int!){ delete_announcements_by_pk(id:$id){ id } }`, { id });
  await audit(g.user, "announcement.delete", "announcement", id);
  return ok();
});

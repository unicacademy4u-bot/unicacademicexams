import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { pick } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = () => safe(async () => {
  const g = await guard("admin", "faculty", "staff"); if (g.error) return g.error;
  const list = (await hasura<{ programmes: any[] }>(`{ programmes(order_by:{name:asc}){ programme_id code name description active } }`)).programmes;
  const counts = await Promise.all(list.map((p) => hasura<{ user_student_aggregate: { aggregate: { count: number } } }>(
    `query($p:Int!){ user_student_aggregate(where:{programme_id:{_eq:$p}, user_role:{_eq:"student"}}){ aggregate{ count } } }`, { p: p.programme_id })));
  return ok({ programmes: list.map((p, i) => ({ ...p, students: counts[i].user_student_aggregate.aggregate.count })) });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const o = pick(await req.json().catch(() => ({})), ["code", "name", "description", "active"]) as Record<string, any>;
  if (!o.code || !o.name) return fail("Code and name are required");
  o.code = String(o.code).trim().toUpperCase().replace(/\s+/g, "_");
  try { await hasura(`mutation($o:programmes_insert_input!){ insert_programmes_one(object:$o){ programme_id } }`, { o }); }
  catch (e: any) { return fail(/unique|duplicate/i.test(e.message) ? "That programme code already exists" : e.message); }
  await audit(g.user, "programme.create", "programme", undefined, { code: o.code });
  return ok();
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.programme_id) return fail("programme_id is required");
  await hasura(`mutation($id:Int!,$s:programmes_set_input!){ update_programmes_by_pk(pk_columns:{programme_id:$id}, _set:$s){ programme_id } }`, { id: Number(b.programme_id), s: pick(b, ["name", "description", "active"]) });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  await hasura(`mutation($id:Int!){ delete_programmes_by_pk(programme_id:$id){ programme_id } }`, { id }); // students keep their account; their programme becomes empty
  await audit(g.user, "programme.delete", "programme", id);
  return ok();
});

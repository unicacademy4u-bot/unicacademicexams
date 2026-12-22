import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num, pick } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const KINDS = {
  year:    { table: "academic_years", pk: "year_id",    fields: ["name", "start_date", "end_date", "is_current"], req: ["name", "start_date", "end_date"], label: "academic year" },
  batch:   { table: "batches",        pk: "batch_id",   fields: ["programme_id", "year_id", "code", "name", "start_date", "end_date", "capacity", "active"], req: ["programme_id", "code", "name"], label: "batch" },
  subject: { table: "subjects",       pk: "subject_id", fields: ["code", "name", "active"], req: ["code", "name"], label: "subject" },
} as const;
type Kind = keyof typeof KINDS;
const kindOf = (v: unknown): Kind | null => (typeof v === "string" && v in KINDS ? (v as Kind) : null);

/** Years, batches (with student counts) and subjects in one call — staff can read, admin edits. */
export const GET = () => safe(async () => {
  const g = await guard("admin", "faculty", "staff"); if (g.error) return g.error;
  const d = await hasura<{ academic_years: any[]; batches: any[]; subjects: any[]; user_student: { batch_id: number | null }[] }>(
    `{ academic_years(order_by:{start_date:desc}){ year_id name start_date end_date is_current }
       batches(order_by:[{active:desc},{code:asc}]){ batch_id programme_id year_id code name start_date end_date capacity active }
       subjects(order_by:{name:asc}){ subject_id code name active }
       user_student(where:{user_role:{_eq:"student"}, batch_id:{_is_null:false}}){ batch_id } }`);
  const counts = new Map<number, number>();
  d.user_student.forEach((u) => counts.set(u.batch_id!, (counts.get(u.batch_id!) ?? 0) + 1));
  return ok({ years: d.academic_years, batches: d.batches.map((b) => ({ ...b, students: counts.get(b.batch_id) ?? 0 })), subjects: d.subjects });
});

function clean(kind: Kind, b: Record<string, any>) {
  const o = pick(b, [...KINDS[kind].fields]) as Record<string, any>;
  for (const k of ["programme_id", "year_id", "capacity"]) if (k in o) o[k] = num(o[k]);
  if (typeof o.code === "string") o.code = o.code.trim().toUpperCase().replace(/\s+/g, "-");
  return o;
}

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const kind = kindOf(b.type); if (!kind) return fail("Unknown type");
  const o = clean(kind, b);
  for (const r of KINDS[kind].req) if (o[r] === undefined || o[r] === null || o[r] === "") return fail(`${r.replace("_", " ")} is required`);
  const K = KINDS[kind];
  try {
    if (kind === "year" && o.is_current) await hasura(`mutation{ update_academic_years(where:{is_current:{_eq:true}}, _set:{is_current:false}){ affected_rows } }`);
    const d = await hasura<any>(`mutation($o:${K.table}_insert_input!){ insert_${K.table}_one(object:$o){ ${K.pk} } }`, { o });
    await audit(g.user, `${kind}.create`, K.table, d[`insert_${K.table}_one`][K.pk], { name: o.name });
  } catch (e: any) { return fail(/unique|duplicate/i.test(e.message) ? `That ${K.label} already exists` : /check/i.test(e.message) ? "The end date must be after the start date" : e.message); }
  return ok();
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const kind = kindOf(b.type); if (!kind) return fail("Unknown type");
  const K = KINDS[kind]; const id = Number(b[K.pk]); if (!id) return fail(`${K.pk} is required`);
  const set = clean(kind, b);
  try {
    if (kind === "year" && set.is_current) await hasura(`mutation{ update_academic_years(where:{is_current:{_eq:true}}, _set:{is_current:false}){ affected_rows } }`);
    await hasura(`mutation($id:Int!,$s:${K.table}_set_input!){ update_${K.table}_by_pk(pk_columns:{${K.pk}:$id}, _set:$s){ ${K.pk} } }`, { id, s: set });
    await audit(g.user, `${kind}.update`, K.table, id, set);
  } catch (e: any) { return fail(/unique|duplicate/i.test(e.message) ? `That ${K.label} already exists` : e.message); }
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const kind = kindOf(u.get("type")); const id = Number(u.get("id"));
  if (!kind || !id) return fail("type and id are required");
  const K = KINDS[kind];
  await hasura(`mutation($id:Int!){ delete_${K.table}_by_pk(${K.pk}:$id){ ${K.pk} } }`, { id }); // students/classes keep existing; their link becomes empty
  await audit(g.user, `${kind}.delete`, K.table, id);
  return ok();
});

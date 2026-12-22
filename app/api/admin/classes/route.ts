import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ownClass } from "@/lib/staff";
import { num, pick } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const FIELDS = "id session subject topic faculty_name faculty_user_id programme_id batch_id subject_id class_date start_time end_time syllabus_link notes_link video_link assignment_link class_status reason_remarks who_updated created_at";
const WRITABLE = ["session", "subject", "topic", "faculty_name", "faculty_user_id", "programme_id", "batch_id", "subject_id", "class_date", "start_time", "end_time", "syllabus_link", "notes_link", "video_link", "assignment_link", "class_status", "reason_remarks"];

/** Faculty see their own classes; admins see everything. Each row says how many students have been marked. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const where: Record<string, any> = {};
  if (u.get("programme_id")) where.programme_id = { _eq: Number(u.get("programme_id")) };
  if (u.get("batch_id")) where.batch_id = { _eq: Number(u.get("batch_id")) };
  if (u.get("faculty_id")) where.faculty_user_id = { _eq: Number(u.get("faculty_id")) };
  if (u.get("from") || u.get("to")) where.class_date = { ...(u.get("from") && { _gte: u.get("from") }), ...(u.get("to") && { _lte: u.get("to") }) };
  if (g.user.role === "faculty") where.faculty_user_id = { _eq: g.user.id };
  const d = await hasura<{ classes: any[] }>(`query($w:classes_bool_exp){ classes(where:$w, order_by:[{class_date:desc_nulls_last},{start_time:desc}], limit:400){ ${FIELDS} } }`, { w: where });
  const ids = d.classes.map((c) => c.id);
  const marks = ids.length ? (await hasura<{ attendance_records: { class_id: number }[] }>(`query($i:[Int!]){ attendance_records(where:{class_id:{_in:$i}}){ class_id } }`, { i: ids })).attendance_records : [];
  const marked = new Map<number, number>(); marks.forEach((m) => marked.set(m.class_id, (marked.get(m.class_id) ?? 0) + 1));
  return ok({ classes: d.classes.map((c) => ({ ...c, marked: marked.get(c.id) ?? 0 })) });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const o = pick(await req.json().catch(() => ({})), WRITABLE) as Record<string, any>;
  if (!o.subject || !o.session) return fail("Batch/session and subject are required");
  for (const k of ["programme_id", "batch_id", "subject_id", "faculty_user_id"]) if (k in o) o[k] = num(o[k]);
  if (o.batch_id) { // a class for a batch belongs to that batch's programme
    const b = await hasura<{ batches_by_pk: { programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ programme_id } }`, { id: o.batch_id });
    if (!b.batches_by_pk) return fail("That batch no longer exists");
    o.programme_id = b.batches_by_pk.programme_id;
  }
  if (g.user.role === "faculty") { o.faculty_user_id = g.user.id; o.faculty_name = g.user.name; }
  else if (o.faculty_user_id && !o.faculty_name) {
    const f = await hasura<{ user_student_by_pk: { name: string } | null }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ name } }`, { id: o.faculty_user_id });
    o.faculty_name = f.user_student_by_pk?.name;
  }
  o.faculty_name ||= g.user.name; o.student_ids = []; o.who_updated = g.user.name;
  try {
    const d = await hasura<{ insert_classes_one: { id: number } }>(`mutation($o:classes_insert_input!){ insert_classes_one(object:$o){ id } }`, { o });
    await audit(g.user, "class.create", "class", d.insert_classes_one.id, { subject: o.subject, date: o.class_date });
    return ok({ id: d.insert_classes_one.id });
  } catch (e: any) { return fail(/uq_classes_batch_slot|duplicate/i.test(e.message) ? "This batch already has a class at that date and start time" : e.message); }
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.id) return fail("id is required");
  if (!(await ownClass(g.user, Number(b.id)))) return fail("You can only change your own classes", 403);
  const set = { ...pick(b, WRITABLE), who_updated: g.user.name } as Record<string, any>;
  for (const k of ["programme_id", "batch_id", "subject_id", "faculty_user_id"]) if (k in set) set[k] = num(set[k]);
  if (g.user.role === "faculty") { delete set.faculty_user_id; delete set.faculty_name; }   // faculty can't reassign a class
  if (set.batch_id) { const bb = await hasura<{ batches_by_pk: { programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ programme_id } }`, { id: set.batch_id }); if (bb.batches_by_pk) set.programme_id = bb.batches_by_pk.programme_id; }
  try { await hasura(`mutation($id:Int!,$s:classes_set_input!){ update_classes_by_pk(pk_columns:{id:$id}, _set:$s){ id } }`, { id: Number(b.id), s: set }); }
  catch (e: any) { return fail(/uq_classes_batch_slot|duplicate/i.test(e.message) ? "This batch already has a class at that date and start time" : e.message); }
  await audit(g.user, "class.update", "class", b.id, { fields: Object.keys(set) });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  await hasura(`mutation($id:Int!){ delete_classes_by_pk(id:$id){ id } }`, { id });
  await audit(g.user, "class.delete", "class", id);
  return ok();
});

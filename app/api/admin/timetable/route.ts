import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num, pick } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";
const SLOT = "slot_id batch_id weekday start_time end_time subject_id subject_name faculty_user_id faculty_name room active";
const WRITABLE = ["batch_id", "weekday", "start_time", "end_time", "subject_id", "subject_name", "faculty_user_id", "room", "active"];

export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const batch = Number(new URL(req.url).searchParams.get("batch_id"));
  const where: Record<string, unknown> = batch ? { batch_id: { _eq: batch } } : g.user.role === "faculty" ? { faculty_user_id: { _eq: g.user.id } } : {};
  const d = await hasura<{ timetable_slots: any[] }>(`query($w:timetable_slots_bool_exp){ timetable_slots(where:$w, order_by:[{weekday:asc},{start_time:asc}]){ ${SLOT} } }`, { w: where });
  return ok({ slots: d.timetable_slots });
});

async function fill(o: Record<string, any>) {
  for (const k of ["batch_id", "weekday", "subject_id", "faculty_user_id"]) if (k in o) o[k] = num(o[k]);
  if (o.subject_id && !o.subject_name) o.subject_name = (await hasura<{ subjects_by_pk: { name: string } | null }>(`query($id:Int!){ subjects_by_pk(subject_id:$id){ name } }`, { id: o.subject_id })).subjects_by_pk?.name;
  if (o.faculty_user_id) o.faculty_name = (await hasura<{ user_student_by_pk: { name: string } | null }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ name } }`, { id: o.faculty_user_id })).user_student_by_pk?.name ?? null;
  else if ("faculty_user_id" in o) o.faculty_name = null;
  return o;
}

const addDays = (d: string, n: number) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86400_000).toISOString().slice(0, 10);

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));

  /* turn a batch's weekly slots into dated classes (skips ones that already exist) */
  if (b.action === "generate") {
    const batchId = Number(b.batch_id), from = String(b.from ?? ""), to = String(b.to ?? "");
    if (!batchId || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return fail("Choose a batch and a valid date range");
    if (addDays(from, 92) < to) return fail("Generate at most 3 months at a time");
    const [batch, slots, existing] = await Promise.all([
      hasura<{ batches_by_pk: { name: string; programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ name programme_id } }`, { id: batchId }),
      hasura<{ timetable_slots: any[] }>(`query($b:Int!){ timetable_slots(where:{batch_id:{_eq:$b}, active:{_eq:true}}){ ${SLOT} } }`, { b: batchId }),
      hasura<{ classes: { class_date: string; start_time: string }[] }>(`query($b:Int!,$f:date!,$t:date!){ classes(where:{batch_id:{_eq:$b}, class_date:{_gte:$f,_lte:$t}}){ class_date start_time } }`, { b: batchId, f: from, t: to }),
    ]);
    if (!batch.batches_by_pk) return fail("Batch not found", 404);
    if (!slots.timetable_slots.length) return fail("This batch has no timetable slots yet. Add the weekly slots first.");
    const have = new Set(existing.classes.map((c) => `${c.class_date}|${(c.start_time ?? "").slice(0, 5)}`));
    const rows: any[] = []; let skipped = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const wd = ((new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;   // Mon=1 … Sun=7
      for (const s of slots.timetable_slots.filter((x) => x.weekday === wd)) {
        if (have.has(`${d}|${s.start_time.slice(0, 5)}`)) { skipped++; continue; }
        rows.push({ session: batch.batches_by_pk.name, subject: s.subject_name, subject_id: s.subject_id, faculty_name: s.faculty_name || "To be assigned", faculty_user_id: s.faculty_user_id,
          programme_id: batch.batches_by_pk.programme_id, batch_id: batchId, class_date: d, start_time: s.start_time, end_time: s.end_time, class_status: "Scheduled", student_ids: [], who_updated: g.user.name });
      }
    }
    if (rows.length) await hasura(`mutation($o:[classes_insert_input!]!){ insert_classes(objects:$o){ affected_rows } }`, { o: rows });
    await audit(g.user, "timetable.generate", "batch", batchId, { from, to, created: rows.length, skipped });
    return ok({ created: rows.length, skipped });
  }

  const o = await fill(pick(b, WRITABLE) as Record<string, any>);
  if (!o.batch_id || !o.weekday || !o.start_time || !o.end_time || !o.subject_name) return fail("Batch, day, start/end time and subject are required");
  if (o.end_time <= o.start_time) return fail("The end time must be after the start time");
  await hasura(`mutation($o:timetable_slots_insert_input!){ insert_timetable_slots_one(object:$o){ slot_id } }`, { o });
  await audit(g.user, "timetable.add_slot", "batch", o.batch_id, { weekday: o.weekday, subject: o.subject_name });
  return ok();
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.slot_id) return fail("slot_id is required");
  const set = await fill(pick(b, WRITABLE) as Record<string, any>);
  if (set.start_time && set.end_time && set.end_time <= set.start_time) return fail("The end time must be after the start time");
  await hasura(`mutation($id:Int!,$s:timetable_slots_set_input!){ update_timetable_slots_by_pk(pk_columns:{slot_id:$id}, _set:$s){ slot_id } }`, { id: Number(b.slot_id), s: set });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  await hasura(`mutation($id:Int!){ delete_timetable_slots_by_pk(slot_id:$id){ slot_id } }`, { id });
  return ok();
});

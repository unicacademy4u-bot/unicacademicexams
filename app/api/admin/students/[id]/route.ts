import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { tasksForStudent } from "@/lib/tasks";
import { isReleased } from "@/lib/release";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** "Student 360": everything about one person on a single page (admin). */
export const GET = (_: Request, { params }: { params: { id: string } }) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(params.id);
  const u = (await hasura<{ user_student_by_pk: any }>(
    `query($id:Int!){ user_student_by_pk(user_id:$id){ user_id name email_id std_id mobile dob class_name school_name school_venue user_role active_status programme_id batch_id study_mode study_place pref_days pref_slot pref_from pref_to photo_at whatsapp_no guardian_name guardian_mobile address joined_on notes last_login_at created_at } }`, { id })).user_student_by_pk;
  if (!u) return fail("User not found", 404);

  const [names, att, results, logins] = await Promise.all([
    hasura<{ programmes_by_pk: { name: string } | null; batches_by_pk: { name: string } | null }>(
      `query($p:Int!,$b:Int!){ programmes_by_pk(programme_id:$p){ name } batches_by_pk(batch_id:$b){ name } }`, { p: u.programme_id ?? 0, b: u.batch_id ?? 0 }),
    hasura<{ attendance_records: any[] }>(`query($u:Int!){ attendance_records(where:{user_id:{_eq:$u}}, order_by:{marked_at:desc}, limit:300){ class_id status reason } }`, { u: id }),
    hasura<{ exam_results: any[]; exams: any[]; answer_keys: any[] }>(
      `query($s:String!){ exam_results(where:{s_id:{_eq:$s}}, order_by:{submitted_at:desc}){ exam_module marks max_marks rank correct wrong skipped submitted_at }
         exams{ exam_module exam_name active } answer_keys{ exam_module published release_at } }`, { s: u.std_id ?? u.email_id }),
    hasura<{ login_attempts: any[] }>(`query($u:Int!){ login_attempts(where:{user_id:{_eq:$u}}, order_by:{created_at:desc}, limit:8){ success reason ip created_at } }`, { u: id }),
  ]);

  const classIds = [...new Set(att.attendance_records.map((a) => a.class_id))];
  const classes = classIds.length ? (await hasura<{ classes: any[] }>(`query($i:[Int!]){ classes(where:{id:{_in:$i}}){ id subject topic class_date } }`, { i: classIds })).classes : [];
  const cBy = new Map(classes.map((c) => [c.id, c]));
  const total = att.attendance_records.length, present = att.attendance_records.filter((a) => a.status === "Present" || a.status === "Late").length;
  const bySubject: Record<string, { present: number; total: number }> = {};
  for (const a of att.attendance_records) { const sName = cBy.get(a.class_id)?.subject ?? "Other"; const t = (bySubject[sName] ??= { present: 0, total: 0 }); t.total++; if (a.status === "Present" || a.status === "Late") t.present++; }

  const examBy = new Map(results.exams.map((e) => [e.exam_module, e])), pub = new Set(results.answer_keys.filter((k) => isReleased(k)).map((k) => k.exam_module));
  const tasks = u.user_role === "student" ? await tasksForStudent({ programmeId: u.programme_id, batchId: u.batch_id, stdId: u.std_id ?? "", email: u.email_id }) : [];

  return ok({
    user: u, programme: names.programmes_by_pk?.name ?? "", batch: names.batches_by_pk?.name ?? "",
    attendance: { total, present, percent: total ? Math.round((present / total) * 100) : null, bySubject: Object.entries(bySubject).map(([subject, v]) => ({ subject, ...v, percent: Math.round((v.present / v.total) * 100) })),
      recent: att.attendance_records.slice(0, 12).map((a) => ({ ...a, subject: cBy.get(a.class_id)?.subject, date: cBy.get(a.class_id)?.class_date })) },
    exams: results.exam_results.map((r) => ({ module: r.exam_module, name: examBy.get(r.exam_module)?.exam_name ?? r.exam_module, marks: r.marks === null ? null : Number(r.marks), maxMarks: r.max_marks === null ? null : Number(r.max_marks), rank: r.rank, correct: r.correct, wrong: r.wrong, skipped: r.skipped, date: r.submitted_at, published: pub.has(r.exam_module) && !examBy.get(r.exam_module)?.active })),
    tasks: tasks.map((t) => ({ id: t.id, title: t.title, due: t.due_date, totalMarks: t.total_marks, submitted: !!t.submission, marks: t.submission?.marks_obtained ?? null, graded: !!t.submission?.graded_at })),
    logins: logins.login_attempts,
  });
});

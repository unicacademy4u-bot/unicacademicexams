import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";
const IST = 5.5 * 3600_000;
const ymd = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);

/** Admin: setup checklist + things that need attention.  Faculty: my day (classes to take / mark) and homework to grade. */
export const GET = () => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const now = Date.now(), today = ymd(now), back14 = ymd(now - 14 * 86400_000);

  if (g.user.role === "faculty") {
    const [cl, tk] = await Promise.all([
      (async () => {
        const c = await hasura<{ classes: any[] }>(`query($f:Int!,$a:date!,$t:date!){ classes(where:{faculty_user_id:{_eq:$f}, class_date:{_gte:$a,_lte:$t}}, order_by:[{class_date:asc},{start_time:asc}]){ id subject topic session class_date start_time end_time class_status batch_id } }`, { f: g.user.id, a: back14, t: today });
        const ids = c.classes.map((x) => x.id);
        const m = ids.length ? await hasura<{ attendance_records: { class_id: number }[] }>(`query($i:[Int!]){ attendance_records(where:{class_id:{_in:$i}}){ class_id } }`, { i: ids }) : { attendance_records: [] };
        return { classes: c.classes, attendance_records: m.attendance_records };
      })(),
      (async () => {
        const t = await hasura<{ tasks: any[] }>(`query($f:Int!){ tasks(where:{created_by_id:{_eq:$f}}, order_by:{created_at:desc}, limit:100){ id title due_date total_marks } }`, { f: g.user.id });
        const ids = t.tasks.map((x) => x.id);
        const s = ids.length ? await hasura<{ task_submissions: { task_id: number; graded_at: string | null }[] }>(`query($i:[Int!]){ task_submissions(where:{task_id:{_in:$i}}){ task_id graded_at } }`, { i: ids }) : { task_submissions: [] };
        return { tasks: t.tasks, task_submissions: s.task_submissions };
      })(),
    ]);
    const marked = new Map<number, number>(); cl.attendance_records.forEach((m) => marked.set(m.class_id, (marked.get(m.class_id) ?? 0) + 1));
    const withMarks = cl.classes.map((c) => ({ ...c, marked: marked.get(c.id) ?? 0 }));
    const live = (c: any) => !/cancel|postpone/i.test(c.class_status ?? "");
    const toGrade = tk.tasks.map((t) => ({ ...t, ungraded: tk.task_submissions.filter((s) => s.task_id === t.id && !s.graded_at).length, submitted: tk.task_submissions.filter((s) => s.task_id === t.id).length })).filter((t) => t.ungraded > 0);
    return ok({
      role: "faculty", name: g.user.name,
      today: withMarks.filter((c) => c.class_date === today),
      unmarked: withMarks.filter((c) => c.class_date < today && live(c) && c.marked === 0).reverse(),
      toGrade, ungradedTotal: toGrade.reduce((a, t) => a + t.ungraded, 0),
    });
  }

  const d = await hasura<any>(`query($t:date!){
    students: user_student_aggregate(where:{user_role:{_eq:"student"}, active_status:{_eq:true}}){ aggregate{ count } }
    noBatch: user_student_aggregate(where:{user_role:{_eq:"student"}, active_status:{_eq:true}, batch_id:{_is_null:true}}){ aggregate{ count } }
    staff: user_student_aggregate(where:{user_role:{_in:["admin","faculty"]}}){ aggregate{ count } }
    programmes: programmes_aggregate{ aggregate{ count } }
    batches: batches_aggregate{ aggregate{ count } }
    slots: timetable_slots_aggregate{ aggregate{ count } }
    notices: announcements_aggregate{ aggregate{ count } }
    exams: exams_aggregate{ aggregate{ count } }
    open: exams(where:{active:{_eq:true}}){ exam_module exam_name }
    closed: exams(where:{active:{_eq:false}}){ exam_module exam_name }
    keys: answer_keys{ exam_module published }
    subs: uniqdata{ exam_module }
    classes_today: classes(where:{class_date:{_eq:$t}}){ id subject class_status }
    ungraded: task_submissions_aggregate(where:{graded_at:{_is_null:true}}){ aggregate{ count } }
    enq_new: enquiries_aggregate(where:{status:{_eq:"new"}}){ aggregate{ count } }
    enq_due: enquiries_aggregate(where:{status:{_in:["contacted","follow_up"]}, follow_up_on:{_lte:$t}}){ aggregate{ count } }
  }`, { t: today });

  const markedToday = d.classes_today.length ? (await hasura<{ attendance_records: { class_id: number }[] }>(`query($i:[Int!]){ attendance_records(where:{class_id:{_in:$i}}){ class_id } }`, { i: d.classes_today.map((c: any) => c.id) })).attendance_records : [];
  const hasKey = new Set(d.keys.map((k: any) => k.exam_module)), pub = new Map(d.keys.map((k: any) => [k.exam_module, k.published]));
  const subCount = new Map<string, number>(); d.subs.forEach((s: any) => subCount.set(s.exam_module, (subCount.get(s.exam_module) ?? 0) + 1));
  const needsKey = d.closed.filter((e: any) => (subCount.get(e.exam_module) ?? 0) > 0 && !hasKey.has(e.exam_module));
  const notPublished = d.closed.filter((e: any) => hasKey.has(e.exam_module) && pub.get(e.exam_module) === false);

  return ok({
    role: "admin", name: g.user.name,
    counts: { students: d.students.aggregate.count, staff: d.staff.aggregate.count, openExams: d.open.length, classesToday: d.classes_today.length, ungraded: d.ungraded.aggregate.count },
    attention: {
      noBatch: d.noBatch.aggregate.count,
      newEnquiries: d.enq_new.aggregate.count, followUps: d.enq_due.aggregate.count,
      needsKey: needsKey.map((e: any) => ({ module: e.exam_module, name: e.exam_name, submissions: subCount.get(e.exam_module) })),
      notPublished: notPublished.map((e: any) => ({ module: e.exam_module, name: e.exam_name })),
      classesNoAttendance: d.classes_today.filter((c: any) => !/cancel|postpone/i.test(c.class_status ?? "") && !markedToday.some((m) => m.class_id === c.id)).length,
      ungraded: d.ungraded.aggregate.count,
    },
    setup: [
      { key: "programmes", label: "Create programmes (JEE, NEET …)", done: d.programmes.aggregate.count > 0, href: "/admin/programmes" },
      { key: "batches", label: "Create batches for the new year", done: d.batches.aggregate.count > 0, href: "/admin/academics" },
      { key: "students", label: "Add or import students", done: d.students.aggregate.count > 0, href: "/admin/users" },
      { key: "timetable", label: "Build the weekly timetable and generate classes", done: d.slots.aggregate.count > 0, href: "/admin/timetable" },
      { key: "exam", label: "Schedule the first exam and add its paper", done: d.exams.aggregate.count > 0, href: "/admin/exams" },
      { key: "notice", label: "Post a first announcement", done: d.notices.aggregate.count > 0, href: "/admin/announcements" },
    ],
  });
});

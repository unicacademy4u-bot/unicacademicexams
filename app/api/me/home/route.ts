import { hasura } from "@/lib/hasura";
import { listExamsForStudent } from "@/lib/exams";
import { audience, classAudience } from "@/lib/scope";
import { examKey, submissionDates } from "@/lib/results";
import { tasksForStudent } from "@/lib/tasks";
import { isReleased } from "@/lib/release";
import { ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

type Item = { id: string; type: "class" | "exam" | "task" | "announcement" | "result"; title: string; text: string; when: string | null; at: string; urgent: boolean; tone: "info" | "warn" | "good" | "bad"; tab: string };

const IST = 5.5 * 3600_000;
const ymd = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
const niceDate = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

/** Everything the student home needs in one call: today's classes, one notification feed, quick numbers. */
export const GET = () => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const now = Date.now(), today = ymd(now), in7 = ymd(now + 7 * 86400_000), nowIso = new Date(now).toISOString();
  const nowHM = new Date(now + IST).toISOString().slice(11, 16);

  const [classes, exams, subs, tasks, ann, att, seen, res] = await Promise.all([
    hasura<{ classes: any[] }>(`query($w:classes_bool_exp){ classes(where:$w, order_by:[{class_date:asc},{start_time:asc}], limit:80){ id subject topic faculty_name class_date start_time end_time class_status created_at video_link notes_link assignment_link } }`,
      { w: { _and: [classAudience(user), { class_date: { _gte: today, _lte: in7 } }] } }),
    listExamsForStudent(user),
    submissionDates(user),
    tasksForStudent(user),
    hasura<{ announcements: any[] }>(`query($w:announcements_bool_exp){ announcements(where:$w, order_by:[{pinned:desc},{publish_at:desc}], limit:15){ id title body pinned publish_at created_by } }`,
      { w: { _and: [audience(user), { publish_at: { _lte: nowIso } }, { _or: [{ expires_at: { _is_null: true } }, { expires_at: { _gt: nowIso } }] }] } }),
    hasura<{ attendance_records: { status: string }[] }>(`query($u:Int!){ attendance_records(where:{user_id:{_eq:$u}}){ status } }`, { u: user.id }),
    hasura<{ user_student_by_pk: { notifications_seen_at: string | null } }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ notifications_seen_at } }`, { id: user.id }),
    hasura<{ exam_results: any[]; answer_keys: { exam_module: string; published: boolean; release_at: string | null }[] }>(
      `query($s:String!){ exam_results(where:{s_id:{_eq:$s}}, order_by:{processed_at:desc}, limit:10){ exam_module marks max_marks rank correct processed_at }
         answer_keys(where:{published:{_eq:true}}){ exam_module published release_at } }`, { s: examKey(user) }),
  ]);

  const items: Item[] = [];
  const submitted = new Set(subs.map((s) => s.exam_module));

  /* classes */
  const todays = classes.classes.filter((c) => c.class_date === today);
  for (const c of classes.classes) {
    const cancelled = /cancel|postpone/i.test(c.class_status ?? "");
    const isToday = c.class_date === today;
    if (isToday && !cancelled) continue;   // today's classes already have their own card
    items.push({
      id: `class-${c.id}`, type: "class", title: `${cancelled ? c.class_status + ": " : ""}${c.subject}${c.topic ? " — " + c.topic : ""}`,
      text: `${isToday ? "Today" : niceDate(c.class_date)} · ${hhmm(c.start_time)}${c.end_time ? "–" + hhmm(c.end_time) : ""} · ${c.faculty_name}`,
      when: c.class_date + "T" + (hhmm(c.start_time) || "00:00"), at: c.created_at, urgent: cancelled || isToday, tone: cancelled ? "bad" : isToday ? "warn" : "info", tab: "attendance",
    });
  }

  /* exams */
  let upcomingExams = 0;
  for (const e of exams) {
    if (submitted.has(e.exam_module)) continue;
    const start = e.start_time ? new Date(e.start_time).getTime() : null;
    if (e.active) { upcomingExams++; items.push({ id: `exam-${e.exam_module}`, type: "exam", title: `Exam open: ${e.exam_name}`, text: `${Math.round(e.duration_sec / 60)} minutes · ${e.total_questions} questions · start whenever you are ready`, when: e.start_time, at: e.start_time ?? nowIso, urgent: true, tone: "warn", tab: "exams" }); }
    else if (start && start > now && start < now + 14 * 86400_000) { upcomingExams++; items.push({ id: `exam-${e.exam_module}`, type: "exam", title: `Upcoming exam: ${e.exam_name}`, text: `${new Date(start).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })} · ${Math.round(e.duration_sec / 60)} min`, when: e.start_time, at: e.start_time!, urgent: start < now + 2 * 86400_000, tone: "info", tab: "exams" }); }
  }

  /* homework / assignments */
  let tasksPending = 0;
  for (const t of tasks) {
    const s = t.submission, due = t.due_date;
    if (s?.graded_at) {
      if (now - new Date(s.graded_at).getTime() < 7 * 86400_000) items.push({ id: `task-${t.id}-g`, type: "task", title: `Graded: ${t.title}`, text: `${s.marks_obtained ?? "—"}${t.total_marks ? " / " + t.total_marks : ""} marks${s.feedback ? " · “" + s.feedback + "”" : ""}`, when: s.graded_at, at: s.graded_at, urgent: false, tone: "good", tab: "tasks" });
    } else if (s) {
      items.push({ id: `task-${t.id}-s`, type: "task", title: `Submitted: ${t.title}`, text: "Waiting for your faculty to grade it", when: s.submitted_at, at: s.submitted_at, urgent: false, tone: "info", tab: "tasks" });
    } else {
      const overdue = !!due && due < today;
      if (due && due <= in7 || overdue || (!due && now - new Date(t.created_at).getTime() < 14 * 86400_000)) {
        tasksPending++;
        const soon = !!due && due <= ymd(now + 2 * 86400_000);
        items.push({ id: `task-${t.id}`, type: "task", title: `${t.task_type ?? "Homework"}: ${t.title}`, text: `${t.subject ? t.subject + " · " : ""}${overdue ? "Overdue since " + niceDate(due!) : due ? "Due " + (due === today ? "today" : niceDate(due)) : "No due date"}${t.who_create_at ? " · by " + t.who_create_at : ""}`, when: due, at: t.created_at, urgent: overdue || soon, tone: overdue ? "bad" : soon ? "warn" : "info", tab: "tasks" });
      } else if (!due || due > in7) tasksPending++;
    }
  }

  /* announcements */
  for (const a of ann.announcements) items.push({ id: `ann-${a.id}`, type: "announcement", title: a.title, text: a.body.length > 220 ? a.body.slice(0, 220) + "…" : a.body, when: a.publish_at, at: a.publish_at, urgent: !!a.pinned, tone: "info", tab: "home" });

  /* newly published results */
  const keyOk = new Set(res.answer_keys.filter((k) => isReleased(k)).map((k) => k.exam_module));
  const examBy = new Map(exams.map((e) => [e.exam_module, e]));
  let lastResult: { name: string; marks: number | null; maxMarks: number | null; rank: number | null; module: string } | null = null;
  for (const r of res.exam_results) {
    const e = examBy.get(r.exam_module);
    if (!e || e.active || !keyOk.has(r.exam_module) || !submitted.has(r.exam_module)) continue;
    lastResult ??= { name: e.exam_name, marks: r.marks === null ? null : Number(r.marks), maxMarks: r.max_marks === null ? null : Number(r.max_marks), rank: r.rank, module: r.exam_module };
    if (now - new Date(r.processed_at).getTime() < 14 * 86400_000)
      items.push({ id: `res-${r.exam_module}`, type: "result", title: `Result published: ${e.exam_name}`, text: r.marks !== null ? `You scored ${Number(r.marks)} / ${Number(r.max_marks)}${r.rank ? " · rank " + r.rank : ""}. Open the question-wise review.` : `${r.correct} correct answers. Open the question-wise review.`, when: r.processed_at, at: r.processed_at, urgent: false, tone: "good", tab: "results" });
  }

  /* order: urgent first (soonest first), then newest */
  items.sort((a, b) => (a.urgent === b.urgent ? (a.urgent ? (a.when ?? "").localeCompare(b.when ?? "") : b.at.localeCompare(a.at)) : a.urgent ? -1 : 1));

  const seenAt = seen.user_student_by_pk.notifications_seen_at ? new Date(seen.user_student_by_pk.notifications_seen_at).getTime() : 0;
  const horizon = now - 14 * 86400_000;
  const feed = items.map((i) => ({ ...i, unread: new Date(i.at).getTime() > Math.max(seenAt, horizon) }));

  const total = att.attendance_records.length, present = att.attendance_records.filter((a) => a.status === "Present" || a.status === "Late").length;
  return ok({
    today: todays.map((c) => ({ id: c.id, subject: c.subject, topic: c.topic, faculty: c.faculty_name, start: hhmm(c.start_time), end: hhmm(c.end_time), status: c.class_status,
      state: /cancel|postpone/i.test(c.class_status ?? "") ? "cancelled" : nowHM >= hhmm(c.end_time || "23:59") ? "done" : nowHM >= hhmm(c.start_time || "00:00") ? "live" : "next", links: { video: c.video_link, notes: c.notes_link, assignment: c.assignment_link } })),
    feed, unread: feed.filter((f) => f.unread).length,
    stats: { attendancePct: total ? Math.round((present / total) * 100) : null, classesMarked: total, tasksPending, upcomingExams, lastResult },
  });
});

import { hasura } from "@/lib/hasura";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** My attendance, newest class first (from attendance_records). */
export const GET = () => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const att = await hasura<{ attendance_records: any[] }>(
    `query($u:Int!){ attendance_records(where:{user_id:{_eq:$u}}, order_by:{marked_at:desc}, limit:400){ id class_id status reason assignment_submitted marked_at } }`, { u: user.id });
  const ids = [...new Set(att.attendance_records.map((a) => a.class_id))];
  const classes = ids.length
    ? (await hasura<{ classes: any[] }>(`query($ids:[Int!]!){ classes(where:{id:{_in:$ids}}){ id subject topic faculty_name class_date start_time end_time notes_link syllabus_link video_link assignment_link } }`, { ids })).classes
    : [];
  const byId = new Map(classes.map((c) => [c.id, c]));
  const records = att.attendance_records.map((a) => {
    const c = byId.get(a.class_id) ?? {};
    return {
      id: a.id, classId: a.class_id, date: c.class_date ?? a.marked_at, subject: c.subject ?? null, topic: c.topic ?? null, faculty: c.faculty_name ?? null,
      start: c.start_time ?? null, end: c.end_time ?? null, status: a.status, reason: a.reason ?? "", assignmentSubmitted: !!a.assignment_submitted,
      links: { notes: c.notes_link ?? null, syllabus: c.syllabus_link ?? null, video: c.video_link ?? null, assignment: c.assignment_link ?? null },
    };
  }).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return ok({ records });
});

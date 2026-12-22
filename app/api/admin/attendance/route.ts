import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ownClass, rosterFor } from "@/lib/staff";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";
const STATUSES = ["Present", "Absent", "Late", "Reason"];

/** Roster for a class (its batch / programme) merged with anything already marked. Faculty: own classes only. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("class_id"));
  if (!id) return fail("class_id is required");
  const c = await ownClass(g.user, id);
  if (!c) return fail("Class not found, or it isn't yours", 404);

  const [people, saved] = await Promise.all([
    rosterFor(c),
    hasura<{ attendance_records: any[] }>(`query($c:Int!){ attendance_records(where:{class_id:{_eq:$c}}){ user_id status reason assignment_submitted marked_at } }`, { c: id }),
  ]);
  const by = new Map(saved.attendance_records.map((r) => [r.user_id, r]));
  // students marked earlier but no longer in the batch stay visible so history isn't lost
  const missing = saved.attendance_records.filter((r) => !people.some((p) => p.user_id === r.user_id)).map((r) => r.user_id);
  const extra = missing.length ? (await hasura<{ user_student: { user_id: number; std_id: string; name: string }[] }>(`query($i:[Int!]){ user_student(where:{user_id:{_in:$i}}){ user_id std_id name } }`, { i: missing })).user_student : [];
  const roster = [...people, ...extra].map((p) => {
    const r = by.get(p.user_id);
    return { user_id: p.user_id, student_id: p.std_id, name: p.name, status: r?.status ?? "", reason: r?.reason ?? "", assignment_submitted: !!r?.assignment_submitted };
  });
  const markedAt = saved.attendance_records.map((r) => r.marked_at).sort().pop() ?? null;
  return ok({ class: c, markedAt, roster });
});

/** Save attendance for a class (marking again updates the same rows — never duplicates). */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const { class_id, attendance_data } = await req.json().catch(() => ({}));
  if (!class_id || !Array.isArray(attendance_data) || !attendance_data.length) return fail("class_id and attendance_data are required");
  const c = await ownClass(g.user, Number(class_id));
  if (!c) return fail("Class not found, or it isn't yours", 404);
  for (const r of attendance_data) if (!r.user_id || !STATUSES.includes(r.status)) return fail("Every student needs a status: Present, Absent, Late or Reason");
  const allowed = new Set([...(await rosterFor(c)).map((p) => p.user_id), ...(await hasura<{ attendance_records: { user_id: number }[] }>(`query($c:Int!){ attendance_records(where:{class_id:{_eq:$c}}){ user_id } }`, { c: c.id })).attendance_records.map((r) => r.user_id)]);
  const rows = attendance_data.filter((r: any) => allowed.has(Number(r.user_id))).map((r: any) => ({
    class_id: c.id, user_id: Number(r.user_id), status: r.status, reason: ["Reason", "Late"].includes(r.status) ? String(r.reason ?? "").slice(0, 300) || null : null,
    assignment_submitted: !!r.assignment_submitted, marked_by: g.user.name, marked_at: new Date().toISOString(),
  }));
  if (!rows.length) return fail("None of those students belong to this class");
  await hasura(`mutation($o:[attendance_records_insert_input!]!){ insert_attendance_records(objects:$o, on_conflict:{constraint:attendance_records_class_user_key, update_columns:[status,reason,assignment_submitted,marked_by,marked_at]}){ affected_rows } }`, { o: rows });
  await audit(g.user, "attendance.mark", "class", c.id, { students: rows.length, present: rows.filter((r) => r.status === "Present" || r.status === "Late").length });
  return ok({ saved: rows.length });
});

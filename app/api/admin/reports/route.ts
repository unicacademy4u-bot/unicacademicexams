import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Attendance % per student for a programme / batch / date range. Faculty see only their own classes. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const where: Record<string, any> = {};
  if (u.get("programme_id")) where.programme_id = { _eq: Number(u.get("programme_id")) };
  if (u.get("batch_id")) where.batch_id = { _eq: Number(u.get("batch_id")) };
  if (u.get("from") || u.get("to")) where.class_date = { ...(u.get("from") && { _gte: u.get("from") }), ...(u.get("to") && { _lte: u.get("to") }) };
  if (g.user.role === "faculty") where.faculty_user_id = { _eq: g.user.id };
  const ids = (await hasura<{ classes: { id: number }[] }>(`query($w:classes_bool_exp){ classes(where:$w){ id } }`, { w: where })).classes.map((c) => c.id);
  const rows = ids.length ? (await hasura<{ attendance_records: { user_id: number; status: string; class_id: number }[] }>(
    `query($i:[Int!]){ attendance_records(where:{class_id:{_in:$i}}){ user_id status class_id } }`, { i: ids })).attendance_records : [];

  const tally = new Map<number, { present: number; absent: number; late: number; reason: number; total: number }>();
  for (const r of rows) {
    const t = tally.get(r.user_id) ?? { present: 0, absent: 0, late: 0, reason: 0, total: 0 };
    t.total++; if (r.status === "Present") t.present++; else if (r.status === "Absent") t.absent++; else if (r.status === "Late") t.late++; else t.reason++;
    tally.set(r.user_id, t);
  }
  const people = tally.size ? (await hasura<{ user_student: { user_id: number; std_id: string; name: string; class_name: string }[] }>(`query($i:[Int!]){ user_student(where:{user_id:{_in:$i}}){ user_id std_id name class_name } }`, { i: [...tally.keys()] })).user_student : [];
  const info = new Map(people.map((p) => [p.user_id, p]));
  const students = [...tally.entries()].map(([id, t]) => ({
    user_id: id, student_id: info.get(id)?.std_id ?? String(id), name: info.get(id)?.name ?? "—", class_name: info.get(id)?.class_name ?? "", ...t,
    percent: t.total ? Math.round(((t.present + t.late) / t.total) * 100) : 0,
  })).sort((a, b) => a.percent - b.percent);
  return ok({ classesCounted: new Set(rows.map((r) => r.class_id)).size, students });
});

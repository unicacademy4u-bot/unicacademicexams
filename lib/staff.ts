import "server-only";
import { hasura } from "@/lib/hasura";
import type { User } from "@/lib/auth";

/** Faculty may only touch their own classes; admins may touch all. Returns the class or null if not allowed / missing. */
export async function ownClass(user: User, id: number) {
  const d = await hasura<{ classes_by_pk: { id: number; faculty_user_id: number | null; programme_id: number | null; batch_id: number | null; student_ids: string[]; subject: string; topic: string | null; session: string; class_date: string | null; start_time: string | null; end_time: string | null; faculty_name: string } | null }>(
    `query($id:Int!){ classes_by_pk(id:$id){ id faculty_user_id programme_id batch_id student_ids subject topic session class_date start_time end_time faculty_name } }`, { id });
  const c = d.classes_by_pk;
  if (!c) return null;
  return user.role === "admin" || c.faculty_user_id === user.id ? c : null;
}

/** Active students who belong to a class: its batch, or (no batch) its programme, plus legacy named students. */
export async function rosterFor(c: { programme_id: number | null; batch_id: number | null; student_ids: string[] }) {
  const or: unknown[] = [];
  if (c.batch_id) or.push({ batch_id: { _eq: c.batch_id } });
  else if (c.programme_id) or.push({ programme_id: { _eq: c.programme_id } });
  if (c.student_ids?.length) or.push({ std_id: { _in: c.student_ids } });
  if (!or.length) return [];
  const d = await hasura<{ user_student: { user_id: number; std_id: string; name: string }[] }>(
    `query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}){ user_id std_id name } }`,
    { w: { _and: [{ user_role: { _eq: "student" } }, { active_status: { _eq: true } }, { _or: or }] } });
  return d.user_student;
}

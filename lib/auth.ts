import "server-only";
import { NextResponse } from "next/server";
import { hasura } from "@/lib/hasura";
import { getSession } from "@/lib/session";

export type Role = "admin" | "faculty" | "student";
export type User = {
  id: number; name: string; stdId: string; email: string; role: Role;
  className: string; schoolName: string; schoolId: string; programmeId: number | null; programmeName: string; batchId: number | null; batchName: string;
};

/** Reads the user fresh from the DB on every request, so deactivation / programme / role changes apply immediately. */
export async function currentUser(): Promise<User | null> {
  const s = getSession();
  if (!s) return null;
  const d = await hasura<{ user_student_by_pk: any }>(
    `query($id:Int!){ user_student_by_pk(user_id:$id){ user_id name email_id std_id user_role class_name school_name school_id active_status programme_id batch_id } }`, { id: s.id });
  const u = d.user_student_by_pk;
  if (!u || u.active_status === false) return null;
  const [p, b] = await Promise.all([
    u.programme_id ? hasura<{ programmes_by_pk: { name: string } | null }>(`query($id:Int!){ programmes_by_pk(programme_id:$id){ name } }`, { id: u.programme_id }) : null,
    u.batch_id ? hasura<{ batches_by_pk: { name: string } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ name } }`, { id: u.batch_id }) : null,
  ]);
  const programmeName = p?.programmes_by_pk?.name ?? "", batchName = b?.batches_by_pk?.name ?? "";
  return {
    id: u.user_id, name: u.name, stdId: u.std_id ?? "", email: u.email_id ?? "", role: (u.user_role ?? "student") as Role,
    className: u.class_name ?? "", schoolName: u.school_name ?? "", schoolId: u.school_id ?? "", programmeId: u.programme_id ?? null, programmeName, batchId: u.batch_id ?? null, batchName,
  };
}

const deny = (message: string, status: number) => NextResponse.json({ success: false, message }, { status });

/** Use at the top of an API route: `const g = await guard("admin"); if (g.error) return g.error;` */
export type Guard = { user: User; error?: undefined } | { user?: undefined; error: NextResponse };
export async function guard(...roles: Role[]): Promise<Guard> {
  let user: User | null = null;
  try { user = await currentUser(); } catch (e) { console.error("guard", e); return { error: deny("Server error", 500) }; }
  if (!user) return { error: deny("Please log in again", 401) };
  if (roles.length && !roles.includes(user.role)) return { error: deny("You don't have access to this", 403) };
  return { user };
}

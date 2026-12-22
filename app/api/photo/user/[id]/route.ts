import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { photoBytes } from "@/lib/photo";
import { fail } from "@/lib/api";

export const dynamic = "force-dynamic";

/** A student's photo as an image. Allowed: the person themself, admins, and office staff for students registered from an enquiry. */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const g = await guard(); if (g.error) return g.error;
  const id = params.id === "me" ? g.user.id : Number(params.id); if (!id) return fail("Not found", 404);
  let allowed = g.user.id === id || g.user.role === "admin";
  if (!allowed && g.user.role === "staff") {                      // office staff: students only
    const e = await hasura<{ user_student_by_pk: { user_role: string } | null }>(`query($u:Int!){ user_student_by_pk(user_id:$u){ user_role } }`, { u: id });
    allowed = e.user_student_by_pk?.user_role === "student";
  }
  if (!allowed) return fail("You don't have access to this", 403);
  const d = await hasura<{ user_student_by_pk: { photo: string | null } | null }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ photo } }`, { id });
  const p = d.user_student_by_pk?.photo; if (!p) return fail("No photo", 404);
  return new Response(photoBytes(p), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } });
}

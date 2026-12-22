import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { buildAdmissionPdf } from "@/lib/admissionPdf";
import { fail } from "@/lib/api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Admission form (PDF) with the photo and every detail. Allowed: the student themself, admins, and office staff for students registered from an enquiry. ?download=1 saves it instead of opening it. */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const g = await guard(); if (g.error) return g.error;
  const id = params.id === "me" ? g.user.id : Number(params.id); if (!id) return fail("Not found", 404);
  let allowed = g.user.id === id || g.user.role === "admin";
  if (!allowed && g.user.role === "staff") {                      // office staff: students only
    const e = await hasura<{ user_student_by_pk: { user_role: string } | null }>(`query($u:Int!){ user_student_by_pk(user_id:$u){ user_role } }`, { u: id });
    allowed = e.user_student_by_pk?.user_role === "student";
  }
  if (!allowed) return fail("You don't have access to this", 403);
  try {
    const d = await hasura<{ user_student_by_pk: any }>(`query($id:Int!){ user_student_by_pk(user_id:$id){
      name std_id email_id mobile whatsapp_no dob class_name school_name school_id school_venue programme_id batch_id guardian_name guardian_mobile address
      study_mode study_place pref_days pref_slot pref_from pref_to joined_on created_at photo } }`, { id });
    const u = d.user_student_by_pk; if (!u) return fail("Student not found", 404);
    const [p, b] = await Promise.all([
      u.programme_id ? hasura<{ programmes_by_pk: { name: string } | null }>(`query($id:Int!){ programmes_by_pk(programme_id:$id){ name } }`, { id: u.programme_id }) : null,
      u.batch_id ? hasura<{ batches_by_pk: { name: string } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ name } }`, { id: u.batch_id }) : null,
    ]);
    const bytes = await buildAdmissionPdf({ ...u, programme: p?.programmes_by_pk?.name ?? null, batch: b?.batches_by_pk?.name ?? null });
    const file = `Admission-${String(u.std_id ?? id).replace(/[^\w-]/g, "")}.pdf`;
    const dl = new URL(req.url).searchParams.get("download") === "1";
    return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${dl ? "attachment" : "inline"}; filename="${file}"`, "Cache-Control": "private, no-store" } });
  } catch (e) { console.error("admission-pdf", e); return fail("Could not create the PDF", 500); }
}

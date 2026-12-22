import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { hashPassword, randomPassword } from "@/lib/password";
import { programmeIdFor } from "@/lib/programme";
import { properName } from "@/lib/names";
import { validateStudy } from "@/lib/study";
import { validateTimeSlot } from "@/lib/timeslot";
import { validateContacts } from "@/lib/contact";
import { cleanPhoto, photoColumns } from "@/lib/photo";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Turn an enquiry into a student account. The generated password is returned ONCE so it can be handed to the family. */
export const POST = (req: Request, { params }: { params: { id: string } }) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const id = Number(params.id);
  const enq = (await hasura<{ enquiries_by_pk: any }>(`query($id:Int!){ enquiries_by_pk(enquiry_id:$id){ enquiry_id name mobile email class_name school_name study_mode study_place home_address pref_days pref_slot pref_from pref_to parent_mobile whatsapp_no photo photo_at status enrolled_user_id } }`, { id })).enquiries_by_pk;
  if (!enq) return fail("Enquiry not found", 404);
  if (enq.enrolled_user_id) return fail("This enquiry has already been registered as a student", 409);

  const b = await req.json().catch(() => ({}));
  const email = String(b.email_id ?? enq.email ?? "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("An email address is needed for the student's login");
  const stdId = String(b.std_id ?? "").trim() || null;
  const password = String(b.password ?? "").trim() || randomPassword();
  if (password.length < 6) return fail("Password must be at least 6 characters");

  const dup = await hasura<{ user_student: unknown[] }>(`query($e:String!,$s:String){ user_student(where:{_or:[{email_id:{_ilike:$e}}${stdId ? ",{std_id:{_eq:$s}}" : ""}]}, limit:1){ user_id } }`, { e: email.replace(/[%_]/g, "\\$&"), s: stdId });
  if (dup.user_student.length) return fail("A user with this email or student ID already exists");

  // mode of studying is part of registration — taken from the enquiry unless the team changes it
  const study = validateStudy({ study_mode: b.study_mode ?? enq.study_mode, study_place: b.study_place ?? enq.study_place, home_address: b.home_address ?? enq.home_address }, true);
  if (!study.ok) return fail(study.error);
  // preferred days + time of day — taken from the enquiry unless the team changes it
  const slot = validateTimeSlot({ pref_days: b.pref_days ?? enq.pref_days, pref_slot: b.pref_slot ?? enq.pref_slot, pref_from: b.pref_from ?? enq.pref_from, pref_to: b.pref_to ?? enq.pref_to }, false);
  if (!slot.ok) return fail(slot.error);
  // parent + WhatsApp numbers and the photo — taken from the enquiry unless the team changes them
  const ct = validateContacts({ parent_mobile: b.parent_mobile ?? b.guardian_mobile ?? enq.parent_mobile, whatsapp_no: b.whatsapp_no ?? enq.whatsapp_no }, enq.mobile, false);
  if (!ct.ok) return fail(ct.error);
  const ph = cleanPhoto(b.photo); if (ph && !ph.ok) return fail(ph.error);
  const photoCols = ph ? photoColumns(ph) : enq.photo ? { photo: enq.photo, photo_at: enq.photo_at } : {};
  const className = String(b.class_name ?? enq.class_name ?? "").trim() || null;
  const o: Record<string, unknown> = {
    name: properName(b.name ?? enq.name), email_id: email, study_mode: study.study_mode, study_place: study.study_place, address: study.home_address, pref_days: slot.pref_days, pref_slot: slot.pref_slot, pref_from: slot.pref_from, pref_to: slot.pref_to, mobile: enq.mobile, class_name: className, school_name: String(b.school_name ?? enq.school_name ?? "").trim() || null,
    dob: b.dob || null, guardian_name: properName(b.guardian_name) || null, guardian_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no, ...photoCols,
    password: hashPassword(password), user_role: "student", active_status: true,
    batch_id: b.batch_id ? Number(b.batch_id) : null,
    programme_id: b.batch_id ? null : className ? await programmeIdFor(className) : null,     // a batch sets the programme itself (database trigger)
  };
  if (stdId) o.std_id = stdId;
  const d = await hasura<{ insert_user_student_one: { user_id: number; std_id: string } }>(`mutation($o:user_student_insert_input!){ insert_user_student_one(object:$o){ user_id std_id } }`, { o });
  const u = d.insert_user_student_one;
  await hasura(`mutation($id:Int!,$u:Int!){ update_enquiries_by_pk(pk_columns:{enquiry_id:$id}, _set:{status:"enrolled", enrolled_user_id:$u}){ enquiry_id } }`, { id, u: u.user_id });
  await audit(g.user, "enquiry.enrol", "enquiry", id, { user_id: u.user_id });
  return ok({ user_id: u.user_id, student: { name: o.name, std_id: u.std_id, email, password } });
});

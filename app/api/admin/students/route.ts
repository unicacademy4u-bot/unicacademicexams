import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { pick } from "@/lib/admin";
import { ledgersFor } from "@/lib/feesdb";
import { properName } from "@/lib/names";
import { validateStudy } from "@/lib/study";
import { validateTimeSlot } from "@/lib/timeslot";
import { validateContacts, cleanPhone } from "@/lib/contact";
import { cleanPhoto, photoColumns } from "@/lib/photo";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** The Students screen for office staff: students only, with the details they need — no email, notes, login history, roles or passwords. */
const FIELDS = "user_id name std_id mobile whatsapp_no dob class_name school_name school_venue active_status programme_id batch_id study_mode study_place pref_days pref_slot pref_from pref_to photo_at guardian_name guardian_mobile address joined_on";
/** What staff may change. Never: email, password, role, student ID, staff notes. */
const EDITABLE = ["name", "mobile", "dob", "class_name", "school_name", "school_venue", "programme_id", "batch_id", "study_mode", "study_place", "pref_days", "pref_slot", "pref_from", "pref_to", "whatsapp_no", "guardian_name", "guardian_mobile", "address", "active_status"];

export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const and: Record<string, any>[] = [{ user_role: { _eq: "student" } }];
  if (u.get("active")) and.push({ active_status: { _eq: u.get("active") === "true" } });
  if (u.get("batch_id")) and.push({ batch_id: { _eq: Number(u.get("batch_id")) } });
  const q = u.get("q")?.trim();
  if (q) and.push({ _or: ["name", "std_id", "mobile", "whatsapp_no", "guardian_mobile"].map((f) => ({ [f]: { _ilike: `%${q.replace(/[%_]/g, "\\$&")}%` } })) });
  const d = await hasura<{ user_student: any[] }>(`query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}, limit:500){ ${FIELDS} } }`, { w: { _and: and } });
  const led = await ledgersFor(d.user_student.map((s) => s.user_id));            // fee status: staff may see who owes
  return ok({ role: g.user.role, students: d.user_student.map((s) => ({ ...s, balance: led.get(s.user_id)?.balance ?? 0, overdue: led.get(s.user_id)?.overdue ?? 0 })) });
});

/** Edit a student, or deactivate / re-activate them. Students are never deleted here. */
export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const id = Number(b.user_id); if (!id) return fail("user_id is required");
  const target = (await hasura<{ user_student_by_pk: { user_role: string } | null }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ user_role } }`, { id })).user_student_by_pk;
  if (!target) return fail("Student not found", 404);
  if (target.user_role !== "student") return fail("You can only change student accounts", 403);

  const set = pick(b, EDITABLE) as Record<string, any>;
  if ("name" in set) { if (!set.name?.trim()) return fail("Name can't be empty"); set.name = properName(set.name); }
  if (set.guardian_name) set.guardian_name = properName(set.guardian_name);
  if ("study_mode" in set) { const st = validateStudy({ study_mode: set.study_mode, study_place: set.study_place, home_address: set.address }, false); if (!st.ok) return fail(st.error); Object.assign(set, { study_mode: st.study_mode, study_place: st.study_place }); if (st.study_place === "home") set.address = st.home_address; }
  if ("pref_slot" in set || "pref_days" in set) { const sl = validateTimeSlot(set, false); if (!sl.ok) return fail(sl.error); Object.assign(set, { pref_days: sl.pref_days, pref_slot: sl.pref_slot, pref_from: sl.pref_from, pref_to: sl.pref_to }); }
  if ("guardian_mobile" in set || "whatsapp_no" in set) { const ct = validateContacts({ parent_mobile: set.guardian_mobile, whatsapp_no: set.whatsapp_no }, cleanPhone(b.mobile), false); if (!ct.ok) return fail(ct.error); Object.assign(set, { guardian_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no }); }
  if ("photo" in b) { const ph = cleanPhoto(b.photo); if (ph && !ph.ok) return fail(ph.error); Object.assign(set, photoColumns(ph)); }
  if (!Object.keys(set).length) return fail("Nothing to change");
  await hasura(`mutation($id:Int!,$s:user_student_set_input!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:$s){ user_id } }`, { id, s: set });
  await audit(g.user, "active_status" in set && Object.keys(set).length === 1 ? (set.active_status ? "student.activate" : "student.deactivate") : "student.update", "user", id, { fields: Object.keys(set) });
  return ok();
});

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { pick } from "@/lib/admin";
import { hashPassword } from "@/lib/password";
import { audit } from "@/lib/audit";
import { properName } from "@/lib/names";
import { validateStudy } from "@/lib/study";
import { validateTimeSlot } from "@/lib/timeslot";
import { validateContacts, cleanPhone } from "@/lib/contact";
import { cleanPhoto, photoColumns } from "@/lib/photo";
import { ALL_ROLES, type Role } from "@/lib/auth";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const FIELDS = "user_id name email_id std_id mobile dob class_name school_name school_id school_venue user_role active_status programme_id batch_id study_mode study_place pref_days pref_slot pref_from pref_to photo_at whatsapp_no guardian_name guardian_mobile address joined_on notes last_login_at created_at";
const WRITABLE = ["name", "email_id", "std_id", "mobile", "dob", "class_name", "school_name", "school_id", "school_venue", "user_role", "active_status", "programme_id", "batch_id", "study_mode", "study_place", "pref_days", "pref_slot", "pref_from", "pref_to", "whatsapp_no", "guardian_name", "guardian_mobile", "address", "joined_on", "notes", "password"];

const cleanRoles = (v: unknown): Role[] => [...new Set((Array.isArray(v) ? v : []).map(String))].filter((r): r is Role => ALL_ROLES.includes(r as Role));
async function setRoles(userId: number, roles: Role[]) {
  await hasura(`mutation($u:Int!,$r:[String!]!){ delete_user_roles(where:{user_id:{_eq:$u}, role:{_nin:$r}}){ affected_rows } }`, { u: userId, r: roles });
  await hasura(`mutation($o:[user_roles_insert_input!]!){ insert_user_roles(objects:$o, on_conflict:{constraint:user_roles_pkey, update_columns:[]}){ affected_rows } }`, { o: roles.map((role) => ({ user_id: userId, role })) });
}

export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const where: Record<string, any> = {};
  if (u.get("role")) {   // anyone who HOLDS the role, not only those whose default it is
    const ids = (await hasura<{ user_roles: { user_id: number }[] }>(`query($r:String!){ user_roles(where:{role:{_eq:$r}}){ user_id } }`, { r: u.get("role") })).user_roles.map((x) => x.user_id);
    where.user_id = { _in: ids.length ? ids : [0] };
  }
  if (u.get("programme_id") === "none") where.programme_id = { _is_null: true };
  else if (u.get("programme_id")) where.programme_id = { _eq: Number(u.get("programme_id")) };
  if (u.get("batch_id") === "none") where.batch_id = { _is_null: true };
  else if (u.get("batch_id")) where.batch_id = { _eq: Number(u.get("batch_id")) };
  if (u.get("active")) where.active_status = { _eq: u.get("active") === "true" };
  const q = u.get("q")?.trim();
  if (q) where._or = ["name", "email_id", "std_id", "mobile"].map((f) => ({ [f]: { _ilike: `%${q}%` } }));
  const d = await hasura<{ user_student: any[] }>(`query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}, limit:1000){ ${FIELDS} } }`, { w: where });
  const ids = d.user_student.map((x) => x.user_id);
  const rr = ids.length ? (await hasura<{ user_roles: { user_id: number; role: Role }[] }>(`query($i:[Int!]){ user_roles(where:{user_id:{_in:$i}}){ user_id role } }`, { i: ids })).user_roles : [];
  const byUser = new Map<number, Role[]>(); rr.forEach((x) => byUser.set(x.user_id, [...(byUser.get(x.user_id) ?? []), x.role]));
  return ok({ users: d.user_student.map((x) => ({ ...x, roles: byUser.get(x.user_id) ?? [x.user_role] })) });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const body = await req.json().catch(() => ({}));
  const o = pick(body, WRITABLE) as Record<string, any>;
  if (!o.name || !o.email_id || !o.mobile || !o.school_name || !o.class_name || !o.password) return fail("Name, email, mobile, school, class and password are required");
  o.email_id = String(o.email_id).trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(o.email_id)) return fail("Enter a valid email address");
  if (String(o.password).length < 6) return fail("Password must be at least 6 characters");
  const roles = cleanRoles(body.roles);
  o.name = properName(o.name); if (o.guardian_name) o.guardian_name = properName(o.guardian_name);
  if ("study_mode" in o || "address" in o) { const st = validateStudy({ study_mode: o.study_mode, study_place: o.study_place, home_address: o.address }, false); if (!st.ok) return fail(st.error); Object.assign(o, { study_mode: st.study_mode, study_place: st.study_place, address: st.home_address ?? o.address ?? null }); }
  if ("pref_slot" in o || "pref_days" in o) { const sl = validateTimeSlot(o, false); if (!sl.ok) return fail(sl.error); Object.assign(o, { pref_days: sl.pref_days, pref_slot: sl.pref_slot, pref_from: sl.pref_from, pref_to: sl.pref_to }); }
  if ("guardian_mobile" in o || "whatsapp_no" in o) { const ct = validateContacts({ parent_mobile: o.guardian_mobile, whatsapp_no: o.whatsapp_no }, cleanPhone(o.mobile), false); if (!ct.ok) return fail(ct.error); Object.assign(o, { guardian_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no }); }
  const ph = cleanPhoto(body.photo); if (ph && !ph.ok) return fail(ph.error); Object.assign(o, photoColumns(ph));
  o.user_role ??= roles[0] ?? "student";
  if (!ALL_ROLES.includes(o.user_role)) return fail("Role must be student, faculty, admin, fsadmin or staff");
  o.active_status ??= true;
  if (!o.std_id) delete o.std_id;                     // blank → generated by the database
  const dup = await hasura<{ user_student: unknown[] }>(`query($e:String!,$s:String){ user_student(where:{_or:[{email_id:{_ilike:$e}}${o.std_id ? ",{std_id:{_eq:$s}}" : ""}]}, limit:1){ user_id } }`, { e: o.email_id.replace(/[%_]/g, "\\$&"), s: o.std_id ?? null });
  if (dup.user_student.length) return fail("A user with this email or student ID already exists");
  o.password = hashPassword(String(o.password));
  const d = await hasura<{ insert_user_student_one: { user_id: number; std_id: string } }>(`mutation($o:user_student_insert_input!){ insert_user_student_one(object:$o){ user_id std_id } }`, { o });
  if (roles.length) await setRoles(d.insert_user_student_one.user_id, [...new Set<Role>([o.user_role, ...roles])]);
  await audit(g.user, "user.create", "user", d.insert_user_student_one.user_id, { name: o.name, role: o.user_role });
  return ok({ user_id: d.insert_user_student_one.user_id, std_id: d.insert_user_student_one.std_id });
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (Array.isArray(b.user_ids)) { // bulk: assign to a programme / activate / deactivate
    const set = pick(b, ["programme_id", "batch_id", "active_status"]);
    if (!Object.keys(set).length) return fail("Nothing to change");
    const d = await hasura<{ update_user_student: { affected_rows: number } }>(`mutation($ids:[Int!]!,$s:user_student_set_input!){ update_user_student(where:{user_id:{_in:$ids}}, _set:$s){ affected_rows } }`, { ids: b.user_ids, s: set });
    await audit(g.user, "user.bulk_update", "user", undefined, { count: b.user_ids.length, set });
    return ok({ updated: d.update_user_student.affected_rows });
  }
  if (!b.user_id) return fail("user_id is required");
  const set = pick(b, WRITABLE) as Record<string, any>;
  if ("name" in set) set.name = properName(set.name);
  if (set.guardian_name) set.guardian_name = properName(set.guardian_name);
  if ("study_mode" in set) { const st = validateStudy({ study_mode: set.study_mode, study_place: set.study_place, home_address: set.address }, false); if (!st.ok) return fail(st.error); Object.assign(set, { study_mode: st.study_mode, study_place: st.study_place }); if (st.study_place === "home") set.address = st.home_address; }
  if ("pref_slot" in set || "pref_days" in set) { const sl = validateTimeSlot(set, false); if (!sl.ok) return fail(sl.error); Object.assign(set, { pref_days: sl.pref_days, pref_slot: sl.pref_slot, pref_from: sl.pref_from, pref_to: sl.pref_to }); }
  if ("guardian_mobile" in set || "whatsapp_no" in set) { const ct = validateContacts({ parent_mobile: set.guardian_mobile, whatsapp_no: set.whatsapp_no }, cleanPhone(b.mobile), false); if (!ct.ok) return fail(ct.error); Object.assign(set, { guardian_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no }); }
  if ("photo" in b) { const ph = cleanPhoto(b.photo); if (ph && !ph.ok) return fail(ph.error); Object.assign(set, photoColumns(ph)); }
  const roles = Array.isArray(b.roles) ? cleanRoles(b.roles) : null;
  if (roles) {
    if (!roles.length) return fail("Give the person at least one role");
    if (!roles.includes(set.user_role ?? roles[0])) set.user_role = roles[0];   // the default role must be one of the mapped roles
    set.user_role ??= roles[0];
    if (Number(b.user_id) === g.user.id && !roles.includes("admin")) return fail("You can't remove your own Admin role");
  }
  if (!set.password) delete set.password; else { if (String(set.password).length < 6) return fail("Password must be at least 6 characters"); set.password = hashPassword(String(set.password)); } // blank = keep current password
  if (set.email_id) set.email_id = String(set.email_id).trim().toLowerCase();
  if (set.user_role && !ALL_ROLES.includes(set.user_role)) return fail("Role must be student, faculty, admin, fsadmin or staff");
  if (Number(b.user_id) === g.user.id && set.active_status === false) return fail("You can't deactivate your own account");
  await hasura(`mutation($id:Int!,$s:user_student_set_input!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:$s){ user_id } }`, { id: Number(b.user_id), s: set });
  if (roles) { await setRoles(Number(b.user_id), [...new Set<Role>([set.user_role, ...roles])]); await audit(g.user, "user.roles", "user", b.user_id, { roles, default: set.user_role }); }
  await audit(g.user, "user.update", "user", b.user_id, { fields: Object.keys(set).filter((k) => k !== "password"), passwordChanged: "password" in set });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  if (id === g.user.id) return fail("You can't delete your own account");
  await hasura(`mutation($id:Int!){ delete_user_student_by_pk(user_id:$id){ user_id } }`, { id });
  await audit(g.user, "user.delete", "user", id);
  return ok();
});

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { pick } from "@/lib/admin";
import { properName } from "@/lib/names";
import { validateStudy } from "@/lib/study";
import { validateTimeSlot } from "@/lib/timeslot";
import { validateContacts, cleanPhone } from "@/lib/contact";
import { cleanPhoto, photoColumns } from "@/lib/photo";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const STATUSES = ["new", "contacted", "follow_up", "enrolled", "closed"];
const SOURCES = ["website", "phone", "walk-in", "referral", "other"];
const FIELDS = "enquiry_id name mobile email class_name school_name study_mode study_place home_address pref_days pref_slot pref_from pref_to parent_mobile whatsapp_no photo_at message source status notes follow_up_on enrolled_user_id created_at updated_at";

/** Enquiries with a count per status. ?status=new  ?q=name/mobile */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const where: Record<string, any> = {};
  if (u.get("status") && STATUSES.includes(u.get("status")!)) where.status = { _eq: u.get("status") };
  const q = u.get("q")?.trim();
  if (q) where._or = ["name", "mobile", "email"].map((f) => ({ [f]: { _ilike: `%${q.replace(/[%_]/g, "\\$&")}%` } }));
  const d = await hasura<any>(`query($w:enquiries_bool_exp){
      enquiries(where:$w, order_by:{created_at:desc}, limit:300){ ${FIELDS} }
      ${STATUSES.map((s) => `c_${s}: enquiries_aggregate(where:{status:{_eq:"${s}"}}){ aggregate{ count } }`).join("\n")}
    }`, { w: where });
  const counts: Record<string, number> = {}; STATUSES.forEach((s) => (counts[s] = d[`c_${s}`].aggregate.count));
  return ok({ enquiries: d.enquiries, counts, role: g.user.role });
});

/** Add an enquiry by hand (phone call / walk-in / referral). */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const o = pick(b, ["name", "mobile", "email", "class_name", "school_name", "message", "source", "notes", "follow_up_on"]) as Record<string, any>;
  if (!o.name?.trim() || !/^\+?[0-9]{8,15}$/.test(String(o.mobile ?? "").replace(/[\s-]/g, ""))) return fail("Name and a valid mobile number are required");
  o.mobile = String(o.mobile).replace(/[\s-]/g, ""); if (o.email) o.email = String(o.email).trim().toLowerCase();
  o.name = properName(o.name);
  const study = validateStudy(b, false); if (!study.ok) return fail(study.error);
  Object.assign(o, { study_mode: study.study_mode, study_place: study.study_place, home_address: study.home_address });
  const slot = validateTimeSlot(b, false); if (!slot.ok) return fail(slot.error);
  Object.assign(o, { pref_days: slot.pref_days, pref_slot: slot.pref_slot, pref_from: slot.pref_from, pref_to: slot.pref_to });
  const ct = validateContacts(b, o.mobile, false); if (!ct.ok) return fail(ct.error);
  Object.assign(o, { parent_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no });
  const ph = cleanPhoto(b.photo); if (ph && !ph.ok) return fail(ph.error);
  Object.assign(o, photoColumns(ph));
  o.source = SOURCES.includes(o.source) ? o.source : "phone";
  const d = await hasura<{ insert_enquiries_one: { enquiry_id: number } }>(`mutation($o:enquiries_insert_input!){ insert_enquiries_one(object:$o){ enquiry_id } }`, { o });
  await audit(g.user, "enquiry.create", "enquiry", d.insert_enquiries_one.enquiry_id, { source: o.source });
  return ok();
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.enquiry_id) return fail("enquiry_id is required");
  const set = pick(b, ["name", "mobile", "email", "class_name", "school_name", "message", "notes", "follow_up_on", "status"]) as Record<string, any>;
  if ("status" in set && (!STATUSES.includes(set.status) || set.status === "enrolled")) return fail("Use “Register as student” to mark an enquiry as enrolled");
  if ("name" in set) set.name = properName(set.name);
  if ("study_mode" in b) { const st = validateStudy(b, false); if (!st.ok) return fail(st.error); Object.assign(set, { study_mode: st.study_mode, study_place: st.study_place, home_address: st.home_address }); }
  if ("pref_slot" in b || "pref_days" in b) { const sl = validateTimeSlot(b, false); if (!sl.ok) return fail(sl.error); Object.assign(set, { pref_days: sl.pref_days, pref_slot: sl.pref_slot, pref_from: sl.pref_from, pref_to: sl.pref_to }); }
  if ("parent_mobile" in b || "whatsapp_no" in b) { const ct = validateContacts({ parent_mobile: b.parent_mobile, whatsapp_no: b.whatsapp_no }, cleanPhone(b.mobile), false); if (!ct.ok) return fail(ct.error); Object.assign(set, { parent_mobile: ct.parent_mobile, whatsapp_no: ct.whatsapp_no }); }
  if ("photo" in b) { const ph = cleanPhoto(b.photo); if (ph && !ph.ok) return fail(ph.error); Object.assign(set, photoColumns(ph)); }
  await hasura(`mutation($id:Int!,$s:enquiries_set_input!){ update_enquiries_by_pk(pk_columns:{enquiry_id:$id}, _set:$s){ enquiry_id } }`, { id: Number(b.enquiry_id), s: set });
  if (set.status) await audit(g.user, "enquiry.status", "enquiry", b.enquiry_id, { status: set.status });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  await hasura(`mutation($id:Int!){ delete_enquiries_by_pk(enquiry_id:$id){ enquiry_id } }`, { id });
  await audit(g.user, "enquiry.delete", "enquiry", id);
  return ok();
});

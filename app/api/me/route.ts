import { hasura } from "@/lib/hasura";
import { fail, ok, requireUser, safe } from "@/lib/api";
import { properName } from "@/lib/names";

export const dynamic = "force-dynamic";

const FIELDS = "name email_id std_id mobile dob class_name school_name school_venue guardian_name guardian_mobile address study_mode study_place pref_days pref_slot pref_from pref_to photo_at whatsapp_no joined_on user_role";

/** My profile. */
export const GET = () => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const d = await hasura<{ user_student_by_pk: any }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ ${FIELDS} } }`, { id: user.id });
  const u = d.user_student_by_pk;
  return ok({ profile: { ...u, programme: user.programmeName, batch: user.batchName } });
});

/** I may update my own contact details (not my name, class, programme or ID — the academy controls those). */
export const PUT = (req: Request) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const b = await req.json().catch(() => ({}));
  const set: Record<string, string | null> = {};
  const text = (v: unknown, max: number) => { const t = String(v ?? "").trim().slice(0, max); return t || null; };
  if ("mobile" in b) { const m = text(b.mobile, 20); if (!m || !/^[0-9+\-\s]{8,15}$/.test(m)) return fail("Enter a valid mobile number"); set.mobile = m; }
  if ("guardian_name" in b) set.guardian_name = properName(text(b.guardian_name, 150)) || null;
  if ("guardian_mobile" in b) { const m = text(b.guardian_mobile, 20); if (m && !/^[0-9+\-\s]{8,15}$/.test(m)) return fail("Enter a valid guardian mobile number"); set.guardian_mobile = m; }
  if ("address" in b) set.address = text(b.address, 400);
  if (!Object.keys(set).length) return fail("Nothing to update");
  await hasura(`mutation($id:Int!,$s:user_student_set_input!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:$s){ user_id } }`, { id: user.id, s: set });
  return ok();
});

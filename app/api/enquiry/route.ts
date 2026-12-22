import { hasura } from "@/lib/hasura";
import { fail, ok } from "@/lib/api";
import { properName } from "@/lib/names";
import { validateStudy } from "@/lib/study";
import { validateTimeSlot } from "@/lib/timeslot";
import { validateContacts } from "@/lib/contact";
import { cleanPhoto, photoColumns } from "@/lib/photo";

export const dynamic = "force-dynamic";

/** Public admission enquiry (no login). Anti-spam: hidden honeypot field, 5 per hour per network, one open enquiry per phone number. */
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (b.website) return ok({ message: "Thank you! We will contact you shortly." });          // honeypot filled → a bot; pretend success

  const name = properName(b.name).slice(0, 150);                      // names are always saved in CAPITAL letters
  const mobile = String(b.mobile ?? "").replace(/[\s-]/g, "").slice(0, 20);
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  if (name.length < 2) return fail("Please enter your name");
  if (!/^\+?[0-9]{8,15}$/.test(mobile)) return fail("Please enter a valid mobile number so we can call you");
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail("That email address doesn't look right");
  if (!String(b.class_name ?? "").trim()) return fail("Please choose the class or course you are interested in");
  const study = validateStudy(b, true);                                // Online / Hybrid / Offline → centre or home → home address
  if (!study.ok) return fail(study.error);
  const slot = validateTimeSlot(b, true);                              // preferred days of the week + time of day
  if (!slot.ok) return fail(slot.error);

  const contacts = validateContacts(b, mobile, true);                  // parent mobile + WhatsApp (blank WhatsApp = same as mobile)
  if (!contacts.ok) return fail(contacts.error);
  const photo = cleanPhoto(b.photo); if (photo && !photo.ok) return fail(photo.error);     // optional, JPEG ≤ 200 KB

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 60) || null;
  try {
    if (ip) {
      const since = new Date(Date.now() - 3600_000).toISOString();
      const n = await hasura<{ enquiries_aggregate: { aggregate: { count: number } } }>(`query($ip:String!,$t:timestamptz!){ enquiries_aggregate(where:{ip:{_eq:$ip}, created_at:{_gte:$t}}){ aggregate{ count } } }`, { ip, t: since });
      if (n.enquiries_aggregate.aggregate.count >= 5) return fail("We have received several enquiries from this connection. Please call us instead.", 429);
    }
    const week = new Date(Date.now() - 7 * 86400_000).toISOString();
    const dup = await hasura<{ enquiries: { enquiry_id: number }[] }>(`query($m:String!,$t:timestamptz!){ enquiries(where:{mobile:{_eq:$m}, status:{_in:["new","contacted","follow_up"]}, created_at:{_gte:$t}}, limit:1){ enquiry_id } }`, { m: mobile, t: week });
    if (dup.enquiries.length) return ok({ message: "We already have your enquiry and will call you soon. Thank you!" });

    await hasura(`mutation($o:enquiries_insert_input!){ insert_enquiries_one(object:$o){ enquiry_id } }`, {
      o: { name, mobile, email: email || null, class_name: String(b.class_name ?? "").slice(0, 100) || null, school_name: String(b.school_name ?? "").trim().slice(0, 200) || null,
           study_mode: study.study_mode, study_place: study.study_place, home_address: study.home_address,
           parent_mobile: contacts.parent_mobile, whatsapp_no: contacts.whatsapp_no, ...photoColumns(photo),
           pref_days: slot.pref_days, pref_slot: slot.pref_slot, pref_from: slot.pref_from, pref_to: slot.pref_to,
           message: String(b.message ?? "").trim().slice(0, 1000) || null, source: "website", ip } });
    return ok({ message: "Thank you! We have received your enquiry and will call you shortly." });
  } catch (e) {
    console.error("enquiry", e);
    return fail("Sorry, we could not save your enquiry. Please call us.", 500);
  }
}

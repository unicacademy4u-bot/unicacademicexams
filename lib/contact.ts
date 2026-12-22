/** Phone numbers for communication: the parent's number and the WhatsApp number. */
export const cleanPhone = (v: unknown) => String(v ?? "").replace(/[\s-]/g, "").slice(0, 20);
export const isPhone = (v: string) => /^\+?[0-9]{8,15}$/.test(v);

export type ContactValue = { parent_mobile: string; whatsapp_no: string };

/** Checks both numbers. `required` = the website enquiry (both must be given). Blank WhatsApp falls back to the student's own mobile. */
export function validateContacts(input: { parent_mobile?: unknown; whatsapp_no?: unknown }, mobile: string, required: boolean):
  { ok: false; error: string } | { ok: true; parent_mobile: string | null; whatsapp_no: string | null } {
  const parent = cleanPhone(input.parent_mobile);
  const wa = cleanPhone(input.whatsapp_no) || (required ? mobile : "");
  if (required && !parent) return { ok: false, error: "Please enter your parent's mobile number" };
  if (parent && !isPhone(parent)) return { ok: false, error: "Please enter a valid parent mobile number" };
  if (required && !wa) return { ok: false, error: "Please enter your WhatsApp number" };
  if (wa && !isPhone(wa)) return { ok: false, error: "Please enter a valid WhatsApp number" };
  return { ok: true, parent_mobile: parent || null, whatsapp_no: wa || null };
}

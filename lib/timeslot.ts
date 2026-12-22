/**
 * Preferred time slot — asked on the enquiry form and kept on the registration (student) record.
 *   WEEK  → which days of the week the student can attend   (Mon–Fri · Sat–Sun · every day · or pick days)
 *   DAILY → what time of the day suits them, every day      (Morning · Afternoon · Evening · or their own from–to)
 * Stored as pref_days (JSON array, 1 = Monday … 7 = Sunday), pref_slot, pref_from, pref_to ("HH:MM", 24 h).
 */
export const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]] as const;

export const WEEK_PRESETS = [
  { key: "weekdays", label: "Weekdays (Mon–Fri)", days: [1, 2, 3, 4, 5] },
  { key: "weekends", label: "Weekends (Sat–Sun)", days: [6, 7] },
  { key: "everyday", label: "Every day", days: [1, 2, 3, 4, 5, 6, 7] },
] as const;

export const DAY_SLOTS = [
  { key: "morning", label: "Morning", range: "6 AM – 12 PM", from: "06:00", to: "12:00" },
  { key: "afternoon", label: "Afternoon", range: "12 PM – 4 PM", from: "12:00", to: "16:00" },
  { key: "evening", label: "Evening", range: "4 PM – 8 PM", from: "16:00", to: "20:00" },
  { key: "custom", label: "Choose my own time", range: "", from: "", to: "" },
] as const;

export type SlotValue = { pref_days: number[]; pref_slot: string; pref_from: string; pref_to: string };
export const EMPTY_SLOT: SlotValue = { pref_days: [], pref_slot: "", pref_from: "", pref_to: "" };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const hhmm = (v: unknown) => String(v ?? "").trim().slice(0, 5);          // the database returns "16:00:00"

/** Turns whatever came from the database / a form into a clean SlotValue (used to fill the form). */
export function toSlotValue(x: { pref_days?: unknown; pref_slot?: unknown; pref_from?: unknown; pref_to?: unknown } | null | undefined): SlotValue {
  const days = Array.isArray(x?.pref_days) ? (x!.pref_days as unknown[]).map(Number).filter((n) => n >= 1 && n <= 7) : [];
  return { pref_days: [...new Set(days)].sort(), pref_slot: String(x?.pref_slot ?? ""), pref_from: hhmm(x?.pref_from), pref_to: hhmm(x?.pref_to) };
}

/** Validates + cleans the slot. `required` = the person must choose days and a time (website enquiry). */
export function validateTimeSlot(input: { pref_days?: unknown; pref_slot?: unknown; pref_from?: unknown; pref_to?: unknown }, required: boolean):
  { ok: false; error: string } | { ok: true; pref_days: number[] | null; pref_slot: string | null; pref_from: string | null; pref_to: string | null } {
  const v = toSlotValue(input);
  if (!v.pref_days.length && !v.pref_slot) {
    return required ? { ok: false, error: "Please choose the days of the week and the time of day that suit you" } : { ok: true, pref_days: null, pref_slot: null, pref_from: null, pref_to: null };
  }
  if (!v.pref_days.length) return { ok: false, error: "Please choose the days of the week that suit you" };
  const slot = DAY_SLOTS.find((s) => s.key === v.pref_slot);
  if (!slot) return { ok: false, error: "Please choose the time of day that suits you: Morning, Afternoon, Evening or your own time" };
  if (slot.key !== "custom") return { ok: true, pref_days: v.pref_days, pref_slot: slot.key, pref_from: slot.from, pref_to: slot.to };
  if (!TIME.test(v.pref_from) || !TIME.test(v.pref_to)) return { ok: false, error: "Please enter the start and end time you prefer" };
  if (v.pref_to <= v.pref_from) return { ok: false, error: "The end time must be after the start time" };
  return { ok: true, pref_days: v.pref_days, pref_slot: "custom", pref_from: v.pref_from, pref_to: v.pref_to };
}

const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`; };

export function daysLabel(days?: unknown): string {
  const d = toSlotValue({ pref_days: days }).pref_days;
  if (!d.length) return "";
  const hit = WEEK_PRESETS.find((p) => p.days.length === d.length && p.days.every((x, i) => x === d[i]));
  return hit ? hit.label : d.map((n) => DAYS.find((x) => x[0] === n)?.[1]).join(", ");
}

export function timeLabel(slot?: unknown, from?: unknown, to?: unknown): string {
  const s = DAY_SLOTS.find((x) => x.key === slot); const f = hhmm(from), t = hhmm(to);
  if (!s) return "";
  if (s.key === "custom") return TIME.test(f) && TIME.test(t) ? `${clock(f)} – ${clock(t)}` : "";
  return `${s.label} (${s.range})`;
}

/** e.g. "Weekdays (Mon–Fri) · Evening (4 PM – 8 PM)" */
export const slotLabel = (x: { pref_days?: unknown; pref_slot?: unknown; pref_from?: unknown; pref_to?: unknown } | null | undefined) =>
  [daysLabel(x?.pref_days), timeLabel(x?.pref_slot, x?.pref_from, x?.pref_to)].filter(Boolean).join(" · ");

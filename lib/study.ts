/** Mode of studying: Online / Hybrid / Offline. Offline and Hybrid ask where (UNIC centre or home); home asks for the home address. */
export const STUDY_MODES = [["online", "Online"], ["hybrid", "Hybrid"], ["offline", "Offline"]] as const;
export const STUDY_PLACES = [["centre", "At UNIC centre"], ["home", "At home"]] as const;
export type StudyMode = "online" | "hybrid" | "offline";
export type StudyPlace = "centre" | "home";

export const needsPlace = (mode?: string | null) => mode === "offline" || mode === "hybrid";

export const studyLabel = (mode?: string | null, place?: string | null) => {
  if (!mode) return "";
  const m = STUDY_MODES.find((x) => x[0] === mode)?.[1] ?? mode;
  const p = place ? STUDY_PLACES.find((x) => x[0] === place)?.[1] : "";
  return p && needsPlace(mode) ? `${m} · ${p}` : m;
};

/** Validates + cleans the three fields. `required` = the person must choose a mode (enquiry / registration). */
export function validateStudy(input: { study_mode?: unknown; study_place?: unknown; home_address?: unknown }, required: boolean):
  { ok: false; error: string } | { ok: true; study_mode: StudyMode | null; study_place: StudyPlace | null; home_address: string | null } {
  const mode = String(input.study_mode ?? "").trim().toLowerCase();
  if (!mode) return required ? { ok: false, error: "Please choose how you want to study: Online, Hybrid or Offline" } : { ok: true, study_mode: null, study_place: null, home_address: null };
  if (!STUDY_MODES.some((m) => m[0] === mode)) return { ok: false, error: "Mode of studying must be Online, Hybrid or Offline" };
  if (!needsPlace(mode)) return { ok: true, study_mode: mode as StudyMode, study_place: null, home_address: null };
  const place = String(input.study_place ?? "").trim().toLowerCase();
  if (!STUDY_PLACES.some((p) => p[0] === place)) return { ok: false, error: "Please choose whether you will study at the UNIC centre or at home" };
  if (place === "centre") return { ok: true, study_mode: mode as StudyMode, study_place: "centre", home_address: null };
  const address = String(input.home_address ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
  if (address.length < 10) return { ok: false, error: "Please enter the full home address" };
  return { ok: true, study_mode: mode as StudyMode, study_place: "home", home_address: address };
}

"use client";
import { needsPlace, STUDY_MODES, STUDY_PLACES } from "@/lib/study";

export type StudyValue = { study_mode: string; study_place: string; home_address: string };

/**
 * Mode of studying (Online · Hybrid · Offline).  Offline / Hybrid → "UNIC centre or home?".  Home → home address.
 * Used on the public enquiry form, the admin registration form and the user editor.
 */
export default function StudyModeFields({ value, onChange, required = true, idPrefix = "sm" }: { value: StudyValue; onChange: (patch: Partial<StudyValue>) => void; required?: boolean; idPrefix?: string }) {
  const chip = (on: boolean) => `rounded-xl border-2 px-4 py-2.5 text-sm font-semibold transition ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600 hover:border-brand-100"}`;
  const mode = value.study_mode;
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-labelledby={`${idPrefix}-mode`}>
        <label id={`${idPrefix}-mode`}>Mode of studying{required && <span className="text-red-500"> *</span>}</label>
        <div className="flex flex-wrap gap-2">
          {STUDY_MODES.map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={mode === k} className={chip(mode === k)}
              onClick={() => onChange({ study_mode: k, study_place: needsPlace(k) ? value.study_place : "", home_address: needsPlace(k) ? value.home_address : "" })}>{l}</button>
          ))}
        </div>
        {mode === "hybrid" && <p className="mt-1.5 text-xs text-slate-500">Hybrid = some classes online and some in person.</p>}
      </div>

      {needsPlace(mode) && (
        <div role="radiogroup" aria-labelledby={`${idPrefix}-place`}>
          <label id={`${idPrefix}-place`}>{mode === "hybrid" ? "Where will the in-person classes be?" : "Where will you study?"}{required && <span className="text-red-500"> *</span>}</label>
          <div className="flex flex-wrap gap-2">
            {STUDY_PLACES.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={value.study_place === k} className={chip(value.study_place === k)}
                onClick={() => onChange({ study_place: k, home_address: k === "home" ? value.home_address : "" })}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {needsPlace(mode) && value.study_place === "home" && (
        <div>
          <label htmlFor={`${idPrefix}-addr`}>Home address{required && <span className="text-red-500"> *</span>}</label>
          <textarea id={`${idPrefix}-addr`} rows={3} required={required} value={value.home_address} onChange={(e) => onChange({ home_address: e.target.value })} placeholder="House / street, area, city, PIN code" />
          <p className="mt-1 text-xs text-slate-500">We use this to arrange classes at your home.</p>
        </div>
      )}
    </div>
  );
}

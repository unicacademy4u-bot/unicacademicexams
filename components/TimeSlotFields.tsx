"use client";
import { DAYS, DAY_SLOTS, WEEK_PRESETS, type SlotValue } from "@/lib/timeslot";

/**
 * Preferred time slot.  WEEK → which days can the student attend.  DAILY → what time of day suits them.
 * Used on the public enquiry form, the admin registration form and the user editor.
 */
export default function TimeSlotFields({ value, onChange, required = true, idPrefix = "ts" }: { value: SlotValue; onChange: (patch: Partial<SlotValue>) => void; required?: boolean; idPrefix?: string }) {
  const chip = (on: boolean) => `rounded-xl border-2 px-3.5 py-2 text-sm font-semibold transition ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600 hover:border-brand-100"}`;
  const days = value.pref_days;
  const sameAs = (p: readonly number[]) => p.length === days.length && p.every((d, i) => d === days[i]);
  const toggle = (d: number) => onChange({ pref_days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort() });
  const star = required && <span className="text-red-500"> *</span>;

  return (
    <div className="space-y-4">
      <div role="group" aria-labelledby={`${idPrefix}-week`}>
        <label id={`${idPrefix}-week`}>Preferred days — every week{star}</label>
        <div className="flex flex-wrap gap-2">
          {WEEK_PRESETS.map((p) => <button key={p.key} type="button" aria-pressed={sameAs(p.days)} className={chip(sameAs(p.days))} onClick={() => onChange({ pref_days: [...p.days] })}>{p.label}</button>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Pick individual days">
          {DAYS.map(([n, l]) => <button key={n} type="button" aria-pressed={days.includes(n)} onClick={() => toggle(n)}
            className={`h-9 min-w-[2.9rem] rounded-lg border-2 px-2 text-xs font-bold transition ${days.includes(n) ? "border-brand-500 bg-brand-500 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-brand-100"}`}>{l}</button>)}
        </div>
        <p className="mt-1.5 text-xs text-slate-500">Choose a quick option or tap the days you can attend.</p>
      </div>

      <div role="radiogroup" aria-labelledby={`${idPrefix}-slot`}>
        <label id={`${idPrefix}-slot`}>Preferred time — every day{star}</label>
        <div className="flex flex-wrap gap-2">
          {DAY_SLOTS.map((s) => (
            <button key={s.key} type="button" role="radio" aria-checked={value.pref_slot === s.key} className={chip(value.pref_slot === s.key)}
              onClick={() => onChange({ pref_slot: s.key, pref_from: s.key === "custom" ? value.pref_from : "", pref_to: s.key === "custom" ? value.pref_to : "" })}>
              {s.label}{s.range && <span className="block text-[11px] font-medium text-slate-400">{s.range}</span>}
            </button>
          ))}
        </div>
      </div>

      {value.pref_slot === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <div><label htmlFor={`${idPrefix}-from`}>From{star}</label><input id={`${idPrefix}-from`} type="time" required={required} value={value.pref_from} onChange={(e) => onChange({ pref_from: e.target.value })} /></div>
          <div><label htmlFor={`${idPrefix}-to`}>To{star}</label><input id={`${idPrefix}-to`} type="time" required={required} value={value.pref_to} onChange={(e) => onChange({ pref_to: e.target.value })} /></div>
        </div>
      )}
    </div>
  );
}

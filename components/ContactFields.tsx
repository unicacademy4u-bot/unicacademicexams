"use client";
import { useEffect, useState } from "react";

/**
 * Parent mobile + WhatsApp number, so the academy knows where to reach the family.
 * "Same as …" choices copy the number automatically — and keep it in step if the mobile number is edited later.
 */
export default function ContactFields({ mobile, parentMobile, whatsapp, onChange, required = false, idPrefix = "ct" }: {
  mobile: string; parentMobile: string; whatsapp: string; required?: boolean; idPrefix?: string;
  onChange: (patch: { parent_mobile?: string; whatsapp_no?: string }) => void;
}) {
  const norm = (v: string) => v.replace(/[\s-]/g, "");
  const [parentSame, setParentSame] = useState(() => !!parentMobile && norm(parentMobile) === norm(mobile));
  const [wa, setWa] = useState<"self" | "parent" | "other">(() => !whatsapp || norm(whatsapp) === norm(mobile) ? "self" : parentMobile && norm(whatsapp) === norm(parentMobile) ? "parent" : "other");

  // keep the copied numbers in step with the numbers they copy
  useEffect(() => { if (parentSame && parentMobile !== mobile) onChange({ parent_mobile: mobile }); }, [parentSame, mobile, parentMobile]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const want = wa === "self" ? mobile : wa === "parent" ? parentMobile : null;
    if (want !== null && whatsapp !== want) onChange({ whatsapp_no: want });
  }, [wa, mobile, parentMobile, whatsapp]); // eslint-disable-line react-hooks/exhaustive-deps

  const star = required && <span className="text-red-500"> *</span>;
  const radio = (v: typeof wa, text: string) => (
    <label key={v} className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700">
      <input type="radio" name={`${idPrefix}-wa`} className="!h-4 !w-4 !p-0" checked={wa === v} onChange={() => { setWa(v); if (v === "other") onChange({ whatsapp_no: "" }); }} />{text}
    </label>);

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-parent`}>Parent / guardian mobile{star}</label>
        <input id={`${idPrefix}-parent`} type="tel" required={required && !parentSame} disabled={parentSame} value={parentSame ? mobile : parentMobile} onChange={(e) => onChange({ parent_mobile: e.target.value })} placeholder="Parent's mobile number" autoComplete="off" />
        <label className="mt-1.5 flex items-center gap-2 !normal-case !tracking-normal !text-xs !font-medium !text-slate-600">
          <input type="checkbox" className="!h-4 !w-4 !p-0" checked={parentSame} onChange={(e) => { setParentSame(e.target.checked); if (!e.target.checked) onChange({ parent_mobile: "" }); }} /> Same as the student&apos;s mobile number
        </label>
      </div>
      <div role="radiogroup" aria-labelledby={`${idPrefix}-wa-l`}>
        <label id={`${idPrefix}-wa-l`}>WhatsApp number for communication{star}</label>
        <div className="space-y-1.5">{radio("self", "Same as the student's mobile")}{(parentMobile || parentSame) && radio("parent", "Same as the parent's mobile")}{radio("other", "A different number")}</div>
        {wa === "other" && <input className="mt-2" type="tel" required={required} value={whatsapp} onChange={(e) => onChange({ whatsapp_no: e.target.value })} placeholder="WhatsApp number" aria-label="WhatsApp number" />}
        {wa !== "other" && <p className="mt-1.5 text-xs text-slate-500">WhatsApp: <b>{(wa === "self" ? mobile : parentSame ? mobile : parentMobile) || "—"}</b></p>}
      </div>
    </div>
  );
}

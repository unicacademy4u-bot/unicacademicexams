"use client";
import { useEffect, useState } from "react";
import StudyModeFields, { type StudyValue } from "./StudyModeFields";
import PasswordInput from "./PasswordInput";
import TimeSlotFields from "./TimeSlotFields";
import { EMPTY_SLOT, type SlotValue } from "@/lib/timeslot";
import { SITE } from "@/lib/site";

/** ⓘ button → a panel that shows, side by side, the Enquiry form (what you fill) and the Registration form (what we fill). */
export default function HowItWorks({ label = "How it works", light = false }: { label?: string; light?: boolean }) {
  const [open, setOpen] = useState(false);
  const [study, setStudy] = useState<StudyValue>({ study_mode: "", study_place: "", home_address: "" });
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc); document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = ""; };
  }, [open]);

  const Row = ({ k, v, req, note }: { k: string; v?: string; req?: boolean; note?: string }) => (
    <div><label>{k}{req && <span className="text-red-500"> *</span>}</label><input readOnly tabIndex={-1} placeholder={v} className="!bg-slate-50" />{note && <p className="mt-1 text-xs text-slate-500">{note}</p>}</div>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="How the enquiry and registration forms work" title="How the enquiry and registration forms work"
        className={`inline-flex items-center gap-1.5 rounded-full text-sm font-semibold ${light ? "text-slate-200 hover:text-gold-400" : "text-brand-600 hover:text-brand-700"}`}>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9.5" /><path d="M12 11v5.5" /><circle cx="12" cy="7.6" r=".6" fill="currentColor" /></svg>{label}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-3 sm:p-6" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="How joining works">
          <div className="mx-auto my-4 max-w-5xl rounded-2xl bg-slate-50 text-ink shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 rounded-t-2xl bg-navy-900 px-6 py-5 text-white">
              <div><h2 className="text-xl font-extrabold">How joining {SITE.name} works</h2><p className="mt-1 text-sm font-bold tracking-widest text-gold-400">{SITE.tagline}</p></div>
              <button onClick={() => setOpen(false)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" aria-label="Close">✕</button>
            </div>

            <ol className="grid gap-3 px-6 pt-6 sm:grid-cols-4">
              {[["1", "You send an enquiry", "Fill the short enquiry form."], ["2", "We call you", "We talk about batches, timings and fees."], ["3", "We register you", "Our team fills the registration form."], ["4", "You log in", "You get your Student ID and password."]].map(([n, t, d]) => (
                <li key={n} className="rounded-xl bg-white p-4 shadow-card ring-1 ring-slate-100"><span className="grid h-7 w-7 place-items-center rounded-full bg-gold-400 text-sm font-black text-navy-900">{n}</span><div className="mt-2 text-sm font-bold">{t}</div><p className="text-xs text-slate-500">{d}</p></li>
              ))}
            </ol>

            <div className="grid gap-6 p-6 lg:grid-cols-2">
              <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-100">
                <div className="mb-1 flex items-center gap-2"><span className="chip bg-sky-100 text-sky-700">Step 1</span><h3 className="font-extrabold">Enquiry form</h3></div>
                <p className="mb-4 text-xs text-slate-500">This is what <b>you</b> fill on the website.</p>
                <div className="space-y-4">
                  <Row k="Your name" v="YOUR NAME" req note="Always in CAPITAL letters — it changes as you type." />
                  <div className="grid grid-cols-2 gap-3"><Row k="Mobile" v="98765 43210" req /><Row k="Email" v="optional" /></div>
                  <Row k="Parent / guardian mobile" v="Parent's mobile number" req note="Tick “Same as the student's mobile” if it is the same number — no need to type it again." />
                  <Row k="WhatsApp number" v="Same as mobile · Same as parent · A different number" req note="Pick one. “Same as …” fills the number for you and keeps it updated." />
                  <Row k="Class / course" v="e.g. JEE Main, NEET UG, GATE" req />
                  <StudyModeFields idPrefix="hw-enq" value={study} onChange={(p) => setStudy({ ...study, ...p })} />
                  <TimeSlotFields idPrefix="hw-enq-ts" value={slot} onChange={(p) => setSlot({ ...slot, ...p })} />
                  <Row k="Your photo" v="📷 Take photo   ⬆ Upload" note="Optional. Cropped to passport size and compressed to under 200 KB automatically." />
                  <Row k="School / college" v="optional" />
                  <div><label>Anything we should know?</label><textarea readOnly tabIndex={-1} rows={2} placeholder="subjects, questions" className="!bg-slate-50" /></div>
                  <div className="rounded-xl bg-brand-600 py-2.5 text-center text-sm font-semibold text-white">Send enquiry</div>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-100">
                <div className="mb-1 flex items-center gap-2"><span className="chip bg-emerald-100 text-emerald-700">Step 3</span><h3 className="font-extrabold">Registration form</h3></div>
                <p className="mb-4 text-xs text-slate-500">This is what <b>our team</b> fills after speaking with you — the details from your enquiry are already in it.</p>
                <div className="space-y-4">
                  <Row k="Full name" v="STUDENT FULL NAME" req note="Capital letters." />
                  <div className="grid grid-cols-2 gap-3"><Row k="Email (your login)" v="name@example.com" req /><Row k="Date of birth" v="DD / MM / YYYY" /></div>
                  <div className="grid grid-cols-2 gap-3"><Row k="Class" v="from your enquiry" /><Row k="Batch" v="chosen by us" /></div>
                  <StudyModeFields idPrefix="hw-reg" value={study} onChange={(p) => setStudy({ ...study, ...p })} />
                  <TimeSlotFields idPrefix="hw-reg-ts" required={false} value={slot} onChange={(p) => setSlot({ ...slot, ...p })} />
                  <Row k="School / college" v="from your enquiry" />
                  <div className="grid grid-cols-2 gap-3"><Row k="Guardian name" v="PARENT NAME" /><Row k="Parent mobile" v="from your enquiry" /></div>
                  <Row k="WhatsApp number" v="from your enquiry" note="Used by the academy to send class and fee messages." />
                  <Row k="Photo" v="📷 Take photo   ⬆ Upload" note="Used on the admission form PDF." />
                  <div className="grid grid-cols-2 gap-3"><Row k="Student ID" v="Auto: UNIC26…" /><div><label>Password</label><PasswordInput readOnly tabIndex={-1} defaultValue="Generated123" className="!bg-slate-50" /><p className="mt-1 text-xs text-slate-500">Made for you. Use the 👁 to see it.</p></div></div>
                  <div className="rounded-xl bg-emerald-600 py-2.5 text-center text-sm font-semibold text-white">Create student account</div>
                  <p className="text-center text-xs text-slate-500">Then an <b>Admission form (PDF)</b> with your photo and all details can be downloaded.</p>
                </div>
              </section>
            </div>
            <p className="px-6 pb-2 text-center text-xs text-slate-500">Try the <b>Mode of studying</b> buttons above — choosing <b>Offline</b> or <b>Hybrid</b> asks “UNIC centre or home?”, and choosing <b>home</b> asks for the home address. Under it, pick the <b>days of the week</b> and the <b>time of day</b> that suit you — the registration form starts with the same choice.</p>
            <div className="flex justify-end gap-3 rounded-b-2xl border-t border-slate-200 p-4"><button onClick={() => setOpen(false)} className="btn-primary">Got it</button></div>
          </div>
        </div>
      )}
    </>
  );
}

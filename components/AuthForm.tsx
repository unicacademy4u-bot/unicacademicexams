"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SITE } from "@/lib/site";
import PasswordInput from "./PasswordInput";
import NameInput from "./NameInput";
import StudyModeFields, { type StudyValue } from "./StudyModeFields";
import TimeSlotFields from "./TimeSlotFields";
import ContactFields from "./ContactFields";
import PhotoField from "./PhotoField";
import { validateContacts } from "@/lib/contact";
import { EMPTY_SLOT, validateTimeSlot, type SlotValue } from "@/lib/timeslot";
import HowItWorks from "./HowItWorks";

export const CLASSES = ["Class 6","Class 7","Class 8","Class 9 - CBSE","Class 9 - State Board","Class 9 - ICSE","Class 10 - CBSE","Class 10 - State Board","Class 10 - ICSE","Class 11 - CBSE (PCM)","Class 11 - CBSE (PCB)","Class 11 - CBSE (Commerce)","Class 11 - State Board","Class 12 - CBSE (PCM)","Class 12 - CBSE (PCB)","Class 12 - CBSE (Commerce)","Class 12 - State Board","JEE Foundation","JEE Main","JEE Advanced","NEET Foundation","NEET UG","JEE Dropper","NEET Dropper","GATE","IIT JAM","Engineering","Diploma","B.Sc","BCA","B.Com"];

async function post(url: string, body: object) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json() as Promise<{ success: boolean; message?: string; target?: string }>;
}

const EMPTY = { name: "", mobile: "", email: "", class_name: "", school_name: "", message: "", website: "", parent_mobile: "", whatsapp_no: "" };

/** Log in, or send an admission enquiry. Accounts are created by the academy after the enquiry — there is no open self-registration. */
export default function AuthForm({ initialMode = "login" }: { initialMode?: "login" | "enquiry" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "enquiry">(initialMode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [f, setF] = useState(EMPTY);
  const [study, setStudy] = useState<StudyValue>({ study_mode: "", study_place: "", home_address: "" });
  const [slot, setSlot] = useState<SlotValue>(EMPTY_SLOT);
  const [photo, setPhoto] = useState<string | null>(null);
  const set = (k: keyof typeof EMPTY, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      const r = await post("/api/auth/login", data);
      if (!r.success) return setMsg({ type: "error", text: r.message ?? "Something went wrong" });
      router.push(r.target ?? "/dashboard"); router.refresh();
    } catch { setMsg({ type: "error", text: "Network error. Please try again." }); }
    finally { setBusy(false); }
  }

  async function enquire(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    // the same checks the server makes, so people get the message straight away
    if (!study.study_mode) return setMsg({ type: "error", text: "Please choose how you want to study: Online, Hybrid or Offline" });
    if (study.study_mode !== "online" && !study.study_place) return setMsg({ type: "error", text: "Please choose whether you will study at the UNIC centre or at home" });
    const ct = validateContacts(f, f.mobile.replace(/[\s-]/g, ""), true); if (!ct.ok) return setMsg({ type: "error", text: ct.error });
    const sl = validateTimeSlot(slot, true); if (!sl.ok) return setMsg({ type: "error", text: sl.error });
    setBusy(true);
    try {
      const r = await post("/api/enquiry", { ...f, ...study, ...slot, photo });
      if (!r.success) return setMsg({ type: "error", text: r.message ?? "Something went wrong" });
      setSent(r.message ?? "Thank you! We will contact you shortly."); setF(EMPTY); setStudy({ study_mode: "", study_place: "", home_address: "" }); setSlot(EMPTY_SLOT); setPhoto(null);
    } catch { setMsg({ type: "error", text: "Network error. Please try again." }); }
    finally { setBusy(false); }
  }

  const star = <span className="text-red-500"> *</span>;
  return (
    <div className="card p-7">
      <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {([["login", "Log in"], ["enquiry", "Enquiry"]] as const).map(([m, l]) => (
          <button key={m} type="button" onClick={() => { setMode(m); setMsg(null); setSent(null); }} className={`rounded-lg py-2 transition ${mode === m ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{l}</button>
        ))}
      </div>

      {mode === "login" ? (
        <form onSubmit={login} className="space-y-4">
          <div><label htmlFor="identifier">Email or Student ID</label><input id="identifier" name="identifier" required placeholder="you@example.com" autoComplete="username" /></div>
          <div><label htmlFor="password">Password</label><PasswordInput id="password" name="password" required autoComplete="current-password" /></div>
          <p className="text-xs text-slate-500">Student accounts are created by the academy. New here? Use the <button type="button" className="font-semibold text-brand-600 underline" onClick={() => setMode("enquiry")}>Enquiry</button> tab.</p>
          {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg.text}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Log in"}</button>
        </form>
      ) : sent ? (
        <div className="py-6 text-center" role="status">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-2xl">✓</div>
          <p className="font-bold">{sent}</p>
          <p className="mt-2 text-sm text-slate-500">Our team will call you and, once you join, give you your student login.</p>
          <p className="mt-5 text-xs font-bold tracking-widest text-brand-700">{SITE.tagline}</p>
          <button className="btn-ghost mt-5" onClick={() => setSent(null)}>Send another enquiry</button>
        </div>
      ) : (
        <form onSubmit={enquire} className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-slate-600">Interested in joining? Tell us a little and we will call you back.</p>
            <HowItWorks label="" />
          </div>
          <div><label htmlFor="name">Your name{star}</label><NameInput id="name" name="name" required value={f.name} onChange={(v) => set("name", v)} autoComplete="name" placeholder="YOUR NAME" /><p className="mt-1 text-xs text-slate-400">Names are written in CAPITAL letters.</p></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="mobile">Mobile{star}</label><input id="mobile" name="mobile" type="tel" required value={f.mobile} onChange={(e) => set("mobile", e.target.value)} autoComplete="tel" /></div>
            <div><label htmlFor="email">Email</label><input id="email" name="email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" /></div>
          </div>
          <ContactFields idPrefix="enq-ct" required mobile={f.mobile} parentMobile={f.parent_mobile} whatsapp={f.whatsapp_no} onChange={(p) => setF((x) => ({ ...x, ...p }))} />
          <div>
            <label htmlFor="class_name">Class / course{star}</label>
            <select id="class_name" name="class_name" required value={f.class_name} onChange={(e) => set("class_name", e.target.value)}><option value="">Select…</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <StudyModeFields idPrefix="enq" value={study} onChange={(p) => setStudy((s) => ({ ...s, ...p }))} />
          <TimeSlotFields idPrefix="enq-ts" value={slot} onChange={(p) => setSlot((s) => ({ ...s, ...p }))} />
          <PhotoField idPrefix="enq-photo" label="Your photo (optional)" value={photo} onChange={setPhoto} hint="Take a photo now or upload one — it is compressed to under 200 KB. You can also bring it when you join." />
          <div><label htmlFor="school_name">School / college</label><input id="school_name" name="school_name" value={f.school_name} onChange={(e) => set("school_name", e.target.value)} /></div>
          <div><label htmlFor="message">Anything we should know?</label><textarea id="message" name="message" rows={3} value={f.message} onChange={(e) => set("message", e.target.value)} placeholder="e.g. subjects, questions" /></div>
          {/* honeypot: real people never see or fill this */}
          <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} /></div>
          {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg.text}</p>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Send enquiry"}</button>
        </form>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/lib/client";
import PasswordInput from "./PasswordInput";
import NameInput from "./NameInput";
import { slotLabel } from "@/lib/timeslot";
import { studyLabel } from "@/lib/study";

type P = { name: string; email_id: string; std_id: string; mobile: string | null; dob: string | null; class_name: string | null; school_name: string | null; school_venue: string | null; guardian_name: string | null; guardian_mobile: string | null; photo_at: string | null; whatsapp_no: string | null; address: string | null; study_mode: string | null; study_place: string | null; pref_days: number[] | null; pref_slot: string | null; pref_from: string | null; pref_to: string | null; joined_on: string | null; programme: string; batch: string };

export default function ProfilePanel() {
  const [p, setP] = useState<P | null>(null);
  const [f, setF] = useState({ mobile: "", guardian_name: "", guardian_mobile: "", address: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { api<{ profile: P }>("/api/me").then((r) => { if (r.success) { setP(r.profile); setF({ mobile: r.profile.mobile ?? "", guardian_name: r.profile.guardian_name ?? "", guardian_mobile: r.profile.guardian_mobile ?? "", address: r.profile.address ?? "" }); } }); }, []);

  async function save(e: React.FormEvent) { e.preventDefault(); const r = await api("/api/me", "PUT", f); setMsg({ ok: r.success, text: r.success ? "Saved." : r.message ?? "Failed" }); }
  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (pw.next !== pw.again) return setPwMsg({ ok: false, text: "The two new passwords don't match" });
    const r = await api("/api/me/password", "POST", { current: pw.current, next: pw.next });
    setPwMsg({ ok: r.success, text: r.success ? "Password changed." : r.message ?? "Failed" });
    if (r.success) setPw({ current: "", next: "", again: "" });
  }
  if (!p) return <p className="text-sm text-slate-500">Loading profile…</p>;

  const Row = ({ k, v }: { k: string; v: string | null | undefined }) => <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</dt><dd className="break-words font-semibold">{v || "—"}</dd></div>;
  const Note = ({ m }: { m: { ok: boolean; text: string } | null }) => m ? <p role={m.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${m.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>{m.text}</p> : null;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="card lg:col-span-2">
        <div className="flex items-center gap-4">{p.photo_at ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/photo/user/me?v=${encodeURIComponent(p.photo_at)}`} alt="Your photo" className="h-20 w-16 rounded-xl object-cover ring-2 ring-gold-400" /> : <div className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-900 text-2xl font-black text-gold-400">{p.name[0]}</div>}<div><h1 className="text-xl font-extrabold">{p.name}</h1><p className="text-sm text-slate-500">Student ID <b>{p.std_id}</b>{p.joined_on && ` · joined ${fmtDate(p.joined_on)}`}</p></div></div>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
          <Row k="Programme" v={p.programme} /><Row k="Batch" v={p.batch} /><Row k="Class" v={p.class_name} /><Row k="School / college" v={p.school_name} />
          <Row k="Mode of studying" v={studyLabel(p.study_mode, p.study_place)} /><Row k="Email" v={p.email_id} /><Row k="Date of birth" v={p.dob ? fmtDate(p.dob) : null} /><Row k="Centre" v={p.school_venue} /><Row k="Preferred time slot" v={slotLabel(p)} /><Row k="WhatsApp number" v={p.whatsapp_no} />
        </dl>
        <a href="/api/admission-pdf/me?download=1" className="btn-ghost mt-4 inline-flex">📄 Download my admission form (PDF)</a>
        <p className="mt-4 text-xs text-slate-400">To change your name, class, programme or batch, please ask the academy office.</p>
      </section>

      <form onSubmit={save} className="card space-y-4">
        <h2 className="font-bold">Contact details</h2>
        <div><label htmlFor="mobile">Your mobile</label><input id="mobile" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} required /></div>
        <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="gn">Parent / guardian name</label><NameInput id="gn" value={f.guardian_name} onChange={(v) => setF({ ...f, guardian_name: v })} /></div><div><label htmlFor="gm">Guardian mobile</label><input id="gm" value={f.guardian_mobile} onChange={(e) => setF({ ...f, guardian_mobile: e.target.value })} /></div></div>
        <div><label htmlFor="ad">Address (home address if you study at home)</label><textarea id="ad" rows={3} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        <Note m={msg} /><button className="btn-primary">Save details</button>
      </form>

      <form onSubmit={changePw} className="card space-y-4">
        <h2 className="font-bold">Change password</h2>
        <div><label htmlFor="cp">Current password</label><PasswordInput id="cp" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></div>
        <div><label htmlFor="np">New password</label><PasswordInput id="np" autoComplete="new-password" minLength={6} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required /></div>
        <div><label htmlFor="np2">New password again</label><PasswordInput id="np2" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} required /></div>
        <Note m={pwMsg} /><button className="btn-primary">Change password</button>
      </form>
    </div>
  );
}

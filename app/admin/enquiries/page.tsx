"use client";
import { useState } from "react";
import { api, fmtDate, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { CLASSES } from "@/components/AuthForm";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, useToast } from "@/components/admin/ui";
import NameInput from "@/components/NameInput";
import PasswordInput from "@/components/PasswordInput";
import StudyModeFields from "@/components/StudyModeFields";
import TimeSlotFields from "@/components/TimeSlotFields";
import ContactFields from "@/components/ContactFields";
import PhotoField from "@/components/PhotoField";
import { slotLabel, toSlotValue } from "@/lib/timeslot";
import HowItWorks from "@/components/HowItWorks";
import { studyLabel } from "@/lib/study";

type E = { enquiry_id: number; name: string; mobile: string; email: string | null; class_name: string | null; school_name: string | null; study_mode: string | null; study_place: string | null; home_address: string | null; pref_days: number[] | null; pref_slot: string | null; pref_from: string | null; pref_to: string | null; parent_mobile: string | null; whatsapp_no: string | null; photo_at: string | null; message: string | null; source: string; status: string; notes: string | null; follow_up_on: string | null; enrolled_user_id: number | null; created_at: string };
const STATUS: [string, string, string][] = [["new", "New", "bg-sky-100 text-sky-700"], ["contacted", "Contacted", "bg-violet-100 text-violet-700"], ["follow_up", "Follow up", "bg-amber-100 text-amber-700"], ["enrolled", "Enrolled", "bg-emerald-100 text-emerald-700"], ["closed", "Closed", "bg-slate-100 text-slate-500"]];
const waLink = (n: string, text: string) => `https://wa.me/${n.replace(/[^0-9]/g, "").replace(/^(\d{10})$/, "91$1")}?text=${encodeURIComponent(text)}`;
const tone = (s: string) => STATUS.find((x) => x[0] === s)?.[2] ?? "";
const ago = (iso: string) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 60 ? `${Math.max(m, 1)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDate(iso); };

export default function Enquiries() {
  const [status, setStatus] = useState(""); const [q, setQ] = useState("");
  const { data, loading, reload } = useApi<{ enquiries: E[]; counts: Record<string, number>; role: string }>(`/api/admin/enquiries?${new URLSearchParams({ ...(status && { status }), ...(q && { q }) })}`);
  const st = useStructure();
  const [edit, setEdit] = useState<(Partial<E> & { photo?: string | null }) | null>(null);
  const [enrol, setEnrol] = useState<(E & Record<string, any>) | null>(null);
  const [doneId, setDoneId] = useState<number | null>(null); const [doneWa, setDoneWa] = useState(""); const [dueOnly, setDueOnly] = useState(false);
  const [done, setDone] = useState<{ name: string; std_id: string; email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast, show } = useToast();
  const isAdmin = (data?.role ?? "admin") === "admin";              // office staff can add / edit / follow up, but not register students or delete
  const photoUrl = (x: { enquiry_id?: number; photo_at?: string | null }) => (x.enquiry_id && x.photo_at ? `/api/photo/enquiry/${x.enquiry_id}?v=${encodeURIComponent(x.photo_at)}` : null);
  const todayStr = new Date().toISOString().slice(0, 10);
  const isDue = (x: E) => !!x.follow_up_on && x.follow_up_on <= todayStr && ["contacted", "follow_up", "new"].includes(x.status);
  const dueCount = (data?.enquiries ?? []).filter(isDue).length;
  const shown = (data?.enquiries ?? []).filter((x) => !dueOnly || isDue(x));
  const counts = data?.counts ?? {}; const total = Object.values(counts).reduce((a, b) => a + b, 0);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/enquiries", edit!.enquiry_id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function quick(x: E, s: string) { const r = await api("/api/admin/enquiries", "PUT", { enquiry_id: x.enquiry_id, status: s }); r.success ? reload() : show("error", r.message ?? "Failed"); }
  async function del(x: E) { if (!confirm(`Delete the enquiry from ${x.name}?`)) return; const r = await api(`/api/admin/enquiries?id=${x.enquiry_id}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed"); }
  async function register(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await api<{ user_id: number; student: { name: string; std_id: string; email: string; password: string } }>(`/api/admin/enquiries/${enrol!.enquiry_id}/enrol`, "POST", enrol);
    setBusy(false);
    if (!r.success) return show("error", r.message ?? "Failed");
    setDoneWa(enrol!.whatsapp_no || enrol!.guardian_mobile || enrol!.mobile || ""); setEnrol(null); setDone(r.student); setDoneId(r.user_id); reload();
  }
  const set = (k: string, v: any) => setEdit((e) => ({ ...e!, [k]: v }));
  const setE = (k: string, v: any) => setEnrol((e) => ({ ...e!, [k]: v }));
  const loginText = done ? `UNIC Academy login\nName: ${done.name}\nStudent ID: ${done.std_id}\nLogin with email (${done.email}) or the Student ID\nPassword: ${done.password}\n(please change the password after your first login)` : "";

  return (
    <>
      <PageHead title="Admission enquiries" sub="People who asked about joining. Call or WhatsApp them, note the outcome, and register them as students — no one can create an account on their own.">
        <HowItWorks label="How the forms look" />
        <button className="btn-primary" onClick={() => setEdit({ source: "phone", status: "new", study_mode: "", study_place: "", home_address: "", pref_days: [], pref_slot: "", pref_from: "", pref_to: "", parent_mobile: "", whatsapp_no: "" })}>+ Add enquiry</button>
      </PageHead>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setStatus("")} className={`chip !px-3.5 !py-1.5 ${status === "" ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>All {total}</button>
        {STATUS.map(([k, l]) => <button key={k} onClick={() => setStatus(k)} className={`chip !px-3.5 !py-1.5 ${status === k ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l} {counts[k] ?? 0}</button>)}
        <button onClick={() => setDueOnly(!dueOnly)} className={`chip !px-3.5 !py-1.5 ${dueOnly ? "bg-red-600 text-white" : "bg-white text-red-600 ring-1 ring-red-200"}`}>🔔 Follow-ups due {dueCount}</button>
        <input className="ml-auto !w-60 !py-2" placeholder="Search name / mobile…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}

      {loading || !data ? <Loading /> : !shown.length ? <Empty>No enquiries here yet. Website enquiries appear automatically; use “Add enquiry” for phone and walk-in ones.</Empty> : (
        <ul className="space-y-3">
          {shown.map((x) => {
            const overdue = x.follow_up_on && x.follow_up_on <= new Date().toISOString().slice(0, 10) && ["contacted", "follow_up"].includes(x.status);
            return (
              <li key={x.enquiry_id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {photoUrl(x) && /* eslint-disable-next-line @next/next/no-img-element */ <img src={photoUrl(x)!} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><span className="text-base font-bold">{x.name}</span><span className={`chip ${tone(x.status)}`}>{STATUS.find((s) => s[0] === x.status)?.[1]}</span><span className="chip bg-slate-100 capitalize text-slate-500">{x.source}</span>{overdue && <span className="chip bg-red-100 text-red-700">Follow-up due {fmtDate(x.follow_up_on)}</span>}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-600"><a href={`tel:${x.mobile}`} className="font-semibold text-brand-600 hover:underline">📞 {x.mobile}</a>{x.email && <a href={`mailto:${x.email}`} className="hover:underline">✉ {x.email}</a>}{x.class_name && <span>🎓 {x.class_name}</span>}{x.school_name && <span>🏫 {x.school_name}</span>}{x.study_mode && <span className="chip bg-brand-50 text-brand-700">📘 {studyLabel(x.study_mode, x.study_place)}</span>}<span className="text-slate-400">{ago(x.created_at)}</span></div>
                    {(x.parent_mobile || x.whatsapp_no) && <p className="mt-2 text-sm text-slate-600">{x.parent_mobile && <>👪 <b>Parent:</b> <a href={`tel:${x.parent_mobile}`} className="text-brand-600 hover:underline">{x.parent_mobile}</a></>}{x.parent_mobile && x.whatsapp_no && "   "}{x.whatsapp_no && <>💬 <b>WhatsApp:</b> <a href={waLink(x.whatsapp_no, `Hello ${x.name}, thank you for your enquiry at UNIC Academy${x.class_name ? ` about ${x.class_name}` : ""}. When is a good time for us to call you?`)} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">{x.whatsapp_no}</a></>}</p>}
                    {slotLabel(x) && <p className="mt-2 text-sm text-slate-600">🕒 <b>Preferred slot:</b> {slotLabel(x)}</p>}
                    {x.study_place === "home" && x.home_address && <p className="mt-2 text-sm text-slate-600">🏠 <b>Home address:</b> {x.home_address}</p>}
                    {x.message && <p className="mt-2 text-sm text-slate-700">“{x.message}”</p>}
                    {x.notes && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900"><b>Notes:</b> {x.notes}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {x.status !== "enrolled" && <select className="!w-auto !py-1.5 !text-xs" value={x.status} onChange={(e) => quick(x, e.target.value)} aria-label="Status">{STATUS.filter((s) => s[0] !== "enrolled").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
                    <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...x })}>Notes / edit</button>
                    {x.status !== "enrolled" && <button className="btn-primary !px-3 !py-1.5" onClick={() => setEnrol({ ...x, email_id: x.email ?? "", batch_id: "", password: "", study_mode: x.study_mode ?? "", study_place: x.study_place ?? "", home_address: x.home_address ?? "", ...toSlotValue(x), guardian_mobile: x.parent_mobile ?? "" })}>Register as student</button>}
                    {x.status === "enrolled" && x.enrolled_user_id && <a className="btn-primary !px-3 !py-1.5" href={`/api/admission-pdf/${x.enrolled_user_id}`} target="_blank" rel="noreferrer">📄 Admission form</a>}
                    {isAdmin && <button className="btn-ghost !px-2.5 !py-1.5 !text-red-600" onClick={() => del(x)} aria-label="Delete">✕</button>}
                  </div>
                </div>
              </li>);
          })}
        </ul>)}

      {edit && (
        <Modal wide title={edit.enquiry_id ? "Edit enquiry" : "Add enquiry"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <F label="Name" hint="Saved in CAPITAL letters"><NameInput required value={edit.name ?? ""} onChange={(v) => set("name", v)} /></F>
            <F label="Mobile"><input required value={edit.mobile ?? ""} onChange={(e) => set("mobile", e.target.value)} /></F>
            <F label="Email"><input type="email" value={edit.email ?? ""} onChange={(e) => set("email", e.target.value)} /></F>
            <F label="Class / course"><select value={edit.class_name ?? ""} onChange={(e) => set("class_name", e.target.value)}><option value="">—</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select></F>
            <F label="School / college"><input value={edit.school_name ?? ""} onChange={(e) => set("school_name", e.target.value)} /></F>
            {!edit.enquiry_id ? <F label="How did they reach us?"><select value={edit.source ?? "phone"} onChange={(e) => set("source", e.target.value)}>{["phone", "walk-in", "referral", "other"].map((s) => <option key={s}>{s}</option>)}</select></F>
              : <F label="Status"><select value={edit.status} disabled={edit.status === "enrolled"} onChange={(e) => set("status", e.target.value)}>{STATUS.filter((s) => s[0] !== "enrolled" || edit.status === "enrolled").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>}
            <F label="Follow up on"><input type="date" value={edit.follow_up_on ?? ""} onChange={(e) => set("follow_up_on", e.target.value)} /></F>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><ContactFields idPrefix="eq-edit-ct" mobile={edit.mobile ?? ""} parentMobile={edit.parent_mobile ?? ""} whatsapp={edit.whatsapp_no ?? ""} onChange={(p) => setEdit((e) => ({ ...e!, ...p }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><PhotoField idPrefix="eq-edit-ph" current={photoUrl(edit)} value={edit.photo} onChange={(v) => set("photo", v)} /></div>
            <div className="sm:col-span-2"><StudyModeFields required={false} idPrefix="eq-edit" value={{ study_mode: edit.study_mode ?? "", study_place: edit.study_place ?? "", home_address: edit.home_address ?? "" }} onChange={(p) => setEdit((e) => ({ ...e!, ...p }))} /></div>
            <div className="sm:col-span-2"><TimeSlotFields required={false} idPrefix="eq-edit-ts" value={toSlotValue(edit)} onChange={(p) => setEdit((e) => ({ ...e!, ...p }))} /></div>
            <div className="sm:col-span-2"><F label="What they asked"><textarea rows={2} value={edit.message ?? ""} onChange={(e) => set("message", e.target.value)} /></F></div>
            <div className="sm:col-span-2"><F label="Staff notes" hint="Call outcomes, fee discussed, visit planned…"><textarea rows={3} value={edit.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></F></div>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>)}

      {enrol && (
        <Modal wide title={`Register ${enrol.name} as a student`} onClose={() => setEnrol(null)}>
          <form onSubmit={register} className="grid gap-4 sm:grid-cols-2">
            <F label="Full name" hint="Saved in CAPITAL letters"><NameInput required value={enrol.name} onChange={(v) => setE("name", v)} /></F>
            <F label="Email (their login)" hint="Required — the student logs in with it"><input required type="email" value={enrol.email_id} onChange={(e) => setE("email_id", e.target.value)} /></F>
            <F label="Class"><select value={enrol.class_name ?? ""} onChange={(e) => setE("class_name", e.target.value)}><option value="">—</option>{CLASSES.map((c) => <option key={c}>{c}</option>)}</select></F>
            <F label="Batch" hint="Sets the programme too"><BatchSelect allLabel="— choose later —" batches={st.batches} value={enrol.batch_id} onChange={(v) => setE("batch_id", v)} /></F>
            <F label="School / college"><input value={enrol.school_name ?? ""} onChange={(e) => setE("school_name", e.target.value)} /></F>
            <F label="Date of birth"><input type="date" value={enrol.dob ?? ""} onChange={(e) => setE("dob", e.target.value)} /></F>
            <F label="Guardian name"><NameInput value={enrol.guardian_name ?? ""} onChange={(v) => setE("guardian_name", v)} /></F>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><ContactFields idPrefix="eq-reg-ct" mobile={enrol.mobile ?? ""} parentMobile={enrol.guardian_mobile ?? ""} whatsapp={enrol.whatsapp_no ?? ""} onChange={(p) => setEnrol((e) => ({ ...e!, ...(p.parent_mobile !== undefined && { guardian_mobile: p.parent_mobile, parent_mobile: p.parent_mobile }), ...(p.whatsapp_no !== undefined && { whatsapp_no: p.whatsapp_no }) }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><PhotoField idPrefix="eq-reg-ph" label="Student photo" current={photoUrl(enrol)} value={enrol.photo} onChange={(v) => setE("photo", v)} hint="Used on the admission form PDF. Take it now or upload — compressed to under 200 KB." /></div>
            <F label="Student ID" hint="Blank = generated (UNIC26…)"><input value={enrol.std_id ?? ""} onChange={(e) => setE("std_id", e.target.value)} /></F>
            <F label="Password" hint="Blank = a secure one is generated and shown once"><PasswordInput value={enrol.password ?? ""} minLength={6} onChange={(e) => setE("password", e.target.value)} autoComplete="new-password" /></F>
            <div className="sm:col-span-2 rounded-xl bg-slate-50 p-4"><StudyModeFields idPrefix="eq-reg" value={{ study_mode: enrol.study_mode ?? "", study_place: enrol.study_place ?? "", home_address: enrol.home_address ?? "" }} onChange={(p) => setEnrol((e) => ({ ...e!, ...p }))} /></div>
            <div className="sm:col-span-2 rounded-xl bg-slate-50 p-4"><TimeSlotFields required={false} idPrefix="eq-reg-ts" value={toSlotValue(enrol)} onChange={(p) => setEnrol((e) => ({ ...e!, ...p }))} /></div>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEnrol(null)}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? "Creating…" : "Create student account"}</button></div>
          </form>
        </Modal>)}

      {done && (
        <Modal title="Student registered ✓" onClose={() => setDone(null)}>
          <div className="space-y-4">
            <Notice kind="ok">{done.name}&apos;s account is ready. The password is shown only now — give it to the family.</Notice>
            <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm">{loginText}</pre>
            <div className="flex justify-end gap-3"><button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(loginText)}>Copy login details</button>{doneWa && <a className="btn-ghost !text-emerald-700" href={waLink(doneWa, loginText)} target="_blank" rel="noreferrer">💬 Send login on WhatsApp</a>}{doneId && <a className="btn-ghost" href={`/api/admission-pdf/${doneId}`} target="_blank" rel="noreferrer">📄 Admission form (PDF)</a>}<button className="btn-primary" onClick={() => setDone(null)}>Done</button></div>
          </div>
        </Modal>)}
    </>
  );
}

"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { api, fmtDate, useApi } from "@/lib/client";
import { inr } from "@/lib/fees";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, useToast } from "@/components/admin/ui";
import NameInput from "@/components/NameInput";
import StudyModeFields from "@/components/StudyModeFields";
import TimeSlotFields from "@/components/TimeSlotFields";
import ContactFields from "@/components/ContactFields";
import PhotoField from "@/components/PhotoField";
import { CLASSES } from "@/components/AuthForm";
import { slotLabel, toSlotValue } from "@/lib/timeslot";
import { studyLabel } from "@/lib/study";

type S = { user_id: number; name: string; std_id: string | null; mobile: string | null; whatsapp_no: string | null; dob: string | null; class_name: string | null; school_name: string | null; school_venue: string | null; active_status: boolean; programme_id: number | null; batch_id: number | null; study_mode: string | null; study_place: string | null; pref_days: number[] | null; pref_slot: string | null; pref_from: string | null; pref_to: string | null; photo_at: string | null; guardian_name: string | null; guardian_mobile: string | null; address: string | null; joined_on: string | null; balance: number; overdue: number };
const wa = (n: string, text = "") => `https://wa.me/${n.replace(/[^0-9]/g, "").replace(/^(\d{10})$/, "91$1")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** Students for office staff: find, edit, deactivate, collect fees and open the admission form. No email, notes, passwords or roles — and no delete. */
export default function Students() {
  const [q, setQ] = useState(""); const [active, setActive] = useState("true"); const [bat, setBat] = useState("");
  const url = useMemo(() => `/api/admin/students?${new URLSearchParams({ ...(q && { q }), ...(active && { active }), ...(bat && { batch_id: bat }) })}`, [q, active, bat]);
  const { data, loading, reload } = useApi<{ students: S[] }>(url);
  const st = useStructure();
  const [edit, setEdit] = useState<(Partial<S> & { photo?: string | null }) | null>(null);
  const { toast, show } = useToast();
  const list = data?.students ?? [];
  const due = list.filter((s) => s.balance > 0).length;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/students", "PUT", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function toggle(s: S) {
    const off = s.active_status;
    if (!confirm(off ? `Deactivate ${s.name}? They will not be able to log in. You can re-activate them any time.` : `Re-activate ${s.name}?`)) return;
    const r = await api("/api/admin/students", "PUT", { user_id: s.user_id, active_status: !off });
    r.success ? (show("ok", off ? "Deactivated" : "Activated"), reload()) : show("error", r.message ?? "Failed");
  }
  const photo = (s: { user_id?: number; photo_at?: string | null }) => (s.user_id && s.photo_at ? `/api/photo/user/${s.user_id}?v=${encodeURIComponent(s.photo_at)}` : null);

  return (
    <>
      <PageHead title="Students" sub="Edit student details, deactivate or re-activate, collect fees and download the admission form. Students can't be deleted from here." />
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <input placeholder="Search name, ID, mobile, WhatsApp…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:col-span-2" />
        <select value={active} onChange={(e) => setActive(e.target.value)} aria-label="Status"><option value="true">Active students</option><option value="false">Deactivated</option><option value="">All</option></select>
        <BatchSelect batches={st.batches} value={bat} allLabel="All batches" onChange={setBat} />
      </div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {!loading && list.length > 0 && <p className="mb-3 text-sm text-slate-500">{list.length} student{list.length === 1 ? "" : "s"}{due ? <> · <b className="text-amber-600">{due} with fees due</b></> : null}</p>}

      {loading ? <Loading /> : !list.length ? <Empty>No students match.</Empty> : (
        <ul className="space-y-3">
          {list.map((s) => (
            <li key={s.user_id} className={`card ${s.active_status ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                {photo(s) ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={photo(s)!} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <div className="grid h-16 w-12 shrink-0 place-items-center rounded-lg bg-brand-900 text-lg font-black text-gold-400">{s.name[0]}</div>}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold">{s.name}</span>
                    <span className="chip bg-slate-100 font-mono text-slate-600">{s.std_id}</span>
                    {!s.active_status && <span className="chip bg-slate-200 text-slate-600">Deactivated</span>}
                    {s.overdue > 0 ? <span className="chip bg-red-100 text-red-700">Overdue {inr(s.overdue)}</span> : s.balance > 0 ? <span className="chip bg-amber-100 text-amber-700">{inr(s.balance)} due</span> : <span className="chip bg-emerald-100 text-emerald-700">Fees up to date</span>}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-600">
                    {s.class_name && <span>🎓 {s.class_name}</span>}{s.batch_id && <span>👥 {st.batchName(s.batch_id)}</span>}
                    {s.mobile && <a href={`tel:${s.mobile}`} className="font-semibold text-brand-600 hover:underline">📞 {s.mobile}</a>}
                    {s.whatsapp_no && <a href={wa(s.whatsapp_no, `Hello ${s.name}, this is UNIC Academy.`)} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">💬 {s.whatsapp_no}</a>}
                    {s.guardian_mobile && <a href={`tel:${s.guardian_mobile}`} className="hover:underline">👪 {s.guardian_name ? `${s.guardian_name} · ` : ""}{s.guardian_mobile}</a>}
                  </div>
                  {(s.study_mode || slotLabel(s)) && <p className="mt-1.5 text-xs text-slate-500">{s.study_mode && <>📘 {studyLabel(s.study_mode, s.study_place)}</>}{s.study_mode && slotLabel(s) && "  ·  "}{slotLabel(s) && <>🕒 {slotLabel(s)}</>}{s.joined_on && <>  ·  joined {fmtDate(s.joined_on)}</>}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/fees/student/${s.user_id}`} className="btn-primary !px-3 !py-1.5">₹ Fees</Link>
                  <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...s })}>Edit</button>
                  <a className="btn-ghost !px-3 !py-1.5" href={`/api/admission-pdf/${s.user_id}`} target="_blank" rel="noreferrer">📄 Admission form</a>
                  <button className={`btn-ghost !px-3 !py-1.5 ${s.active_status ? "!text-red-600" : "!text-emerald-700"}`} onClick={() => toggle(s)}>{s.active_status ? "Deactivate" : "Activate"}</button>
                </div>
              </div>
            </li>))}
        </ul>)}

      {edit && (
        <Modal wide title={`Edit ${edit.name ?? "student"}`} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <F label="Full name" hint="Saved in CAPITAL letters"><NameInput required value={edit.name ?? ""} onChange={(v) => setEdit((e) => ({ ...e!, name: v }))} /></F>
            <F label="Mobile"><input required value={edit.mobile ?? ""} onChange={(e) => setEdit((x) => ({ ...x!, mobile: e.target.value }))} /></F>
            <F label="Class"><select value={edit.class_name ?? ""} onChange={(e) => setEdit((x) => ({ ...x!, class_name: e.target.value }))}><option value="">—</option>{edit.class_name && !CLASSES.includes(edit.class_name) && <option>{edit.class_name}</option>}{CLASSES.map((c) => <option key={c}>{c}</option>)}</select></F>
            <F label="Batch" hint="Sets the programme too"><BatchSelect allLabel="— none —" batches={st.batches} value={edit.batch_id ?? ""} onChange={(v) => setEdit((x) => ({ ...x!, batch_id: v ? Number(v) : null }))} /></F>
            <F label="School / college"><input value={edit.school_name ?? ""} onChange={(e) => setEdit((x) => ({ ...x!, school_name: e.target.value }))} /></F>
            <F label="Date of birth"><input type="date" value={edit.dob ?? ""} onChange={(e) => setEdit((x) => ({ ...x!, dob: e.target.value }))} /></F>
            <F label="Guardian name"><NameInput value={edit.guardian_name ?? ""} onChange={(v) => setEdit((e) => ({ ...e!, guardian_name: v }))} /></F>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><ContactFields idPrefix="stf-ct" mobile={edit.mobile ?? ""} parentMobile={edit.guardian_mobile ?? ""} whatsapp={edit.whatsapp_no ?? ""} onChange={(p) => setEdit((e) => ({ ...e!, ...(p.parent_mobile !== undefined && { guardian_mobile: p.parent_mobile }), ...(p.whatsapp_no !== undefined && { whatsapp_no: p.whatsapp_no }) }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><PhotoField idPrefix="stf-ph" current={photo(edit)} value={edit.photo} onChange={(v) => setEdit((e) => ({ ...e!, photo: v }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><StudyModeFields required={false} idPrefix="stf" value={{ study_mode: edit.study_mode ?? "", study_place: edit.study_place ?? "", home_address: edit.address ?? "" }} onChange={(p) => setEdit((e) => ({ ...e!, ...(p.study_mode !== undefined && { study_mode: p.study_mode }), ...(p.study_place !== undefined && { study_place: p.study_place }), ...(p.home_address !== undefined && { address: p.home_address }) }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><TimeSlotFields required={false} idPrefix="stf-ts" value={toSlotValue(edit)} onChange={(p) => setEdit((e) => ({ ...e!, ...p }))} /></div>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>)}
    </>
  );
}

"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { api, fmtDate, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, Table, Th, useToast } from "@/components/admin/ui";

type C = { id?: number; session: string; subject: string; topic: string | null; faculty_name: string; faculty_user_id: number | string | null; programme_id: number | string | null; batch_id: number | string | null; subject_id: number | string | null; class_date: string | null; start_time: string | null; end_time: string | null; syllabus_link: string | null; notes_link: string | null; video_link: string | null; assignment_link: string | null; class_status: string | null; marked?: number };
const STATUS = ["Scheduled", "Completed", "Cancelled", "Postponed"];
const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : "");
const today = () => new Date().toISOString().slice(0, 10);

export default function Classes({ }: {}) {
  const st = useStructure();
  const me = useApi<{ profile: { user_role: string } }>("/api/me").data;
  const isFaculty = me?.profile?.user_role === "faculty";
  const [prog, setProg] = useState(""); const [bat, setBat] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const url = useMemo(() => `/api/admin/classes?${new URLSearchParams({ ...(prog && { programme_id: prog }), ...(bat && { batch_id: bat }), ...(from && { from }), ...(to && { to }) })}`, [prog, bat, from, to]);
  const { data, loading, reload } = useApi<{ classes: C[] }>(url);
  const faculty = useApi<{ users: { user_id: number; name: string }[] }>("/api/admin/users?role=faculty").data?.users ?? [];
  const [edit, setEdit] = useState<C | null>(null);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/classes", edit!.id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(c: C) { if (!confirm(`Delete this ${c.subject} class and its attendance?`)) return; const r = await api(`/api/admin/classes?id=${c.id}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Only admins can delete classes"); }
  const set = (k: keyof C, v: any) => setEdit({ ...edit!, [k]: v });
  const blank = (): C => ({ session: "", subject: "", topic: "", faculty_name: "", faculty_user_id: "", programme_id: prog, batch_id: bat, subject_id: "", class_date: today(), start_time: "", end_time: "", syllabus_link: "", notes_link: "", video_link: "", assignment_link: "", class_status: "Scheduled" });

  return (
    <>
      <PageHead title={isFaculty ? "My classes" : "Classes & attendance"} sub="Pick a class to mark attendance. Admins can also schedule a whole month at once from the Timetable.">
        <button className="btn-primary" onClick={() => setEdit(blank())}>+ New class</button>
      </PageHead>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <ProgrammeSelect programmes={st.programmes} value={prog} onChange={(v) => { setProg(v); setBat(""); }} />
        <BatchSelect batches={st.batches} programmeId={prog} value={bat} onChange={setBat} />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
      </div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.classes?.length ? <Empty>No classes found.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th>Date</Th><Th>Class</Th><Th>Batch</Th><Th>Attendance</Th><Th>Status</Th><Th /></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.classes.map((c) => (
            <tr key={c.id}>
              <td className="whitespace-nowrap px-4 py-3 text-xs">{fmtDate(c.class_date)}<div className="text-slate-400">{hhmm(c.start_time)}{c.end_time && `–${hhmm(c.end_time)}`}</div></td>
              <td className="px-4 py-3"><div className="font-semibold">{c.subject}{c.topic && <span className="font-normal text-slate-500"> — {c.topic}</span>}</div><div className="text-xs text-slate-500">{c.faculty_name}</div></td>
              <td className="px-4 py-3 text-xs">{c.batch_id ? st.batchName(Number(c.batch_id)) : c.programme_id ? st.programmeName(Number(c.programme_id)) : <span className="text-amber-600">No batch</span>}</td>
              <td className="px-4 py-3">{c.marked ? <span className="chip bg-emerald-100 text-emerald-700">✓ {c.marked} marked</span> : <span className="chip bg-slate-100 text-slate-500">Not marked</span>}</td>
              <td className="px-4 py-3"><span className="chip bg-slate-100 text-slate-600">{c.class_status ?? "—"}</span></td>
              <td className="whitespace-nowrap px-4 py-3 text-right"><Link href={`/admin/attendance/${c.id}`} className="btn-primary !px-3 !py-1.5">Attendance</Link> <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...c, start_time: hhmm(c.start_time), end_time: hhmm(c.end_time), faculty_user_id: c.faculty_user_id ?? "", batch_id: c.batch_id ?? "", programme_id: c.programme_id ?? "", subject_id: c.subject_id ?? "" })}>Edit</button>{!isFaculty && <> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(c)}>✕</button></>}</td>
            </tr>))}</tbody>
        </Table>)}

      {edit && (
        <Modal wide title={edit.id ? "Edit class" : "New class"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <F label="Programme"><ProgrammeSelect allLabel="— none —" programmes={st.programmes} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v, batch_id: "" })} /></F>
            <F label="Batch" hint="The batch's students form the roster"><BatchSelect allLabel="Whole programme" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => { const b = st.batches.find((x) => x.batch_id === Number(v)); setEdit({ ...edit, batch_id: v, programme_id: b ? b.programme_id : edit.programme_id, session: edit.session || b?.name || "" }); }} /></F>
            <F label="Subject"><select value={edit.subject_id ?? ""} onChange={(e) => { const s = st.subjects.find((x) => x.subject_id === Number(e.target.value)); setEdit({ ...edit, subject_id: e.target.value, subject: s?.name ?? edit.subject }); }}><option value="">Other (type below)…</option>{st.subjects.filter((s) => s.active).map((s) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}</select></F>
            <F label="Subject name"><input required value={edit.subject} onChange={(e) => set("subject", e.target.value)} /></F>
            <F label="Topic"><input value={edit.topic ?? ""} onChange={(e) => set("topic", e.target.value)} /></F>
            <F label="Batch / session label"><input required value={edit.session} onChange={(e) => set("session", e.target.value)} placeholder="e.g. JEE 2026-27 · Batch A" /></F>
            {!isFaculty && <F label="Faculty"><select value={edit.faculty_user_id ?? ""} onChange={(e) => { const f = faculty.find((x) => x.user_id === Number(e.target.value)); setEdit({ ...edit, faculty_user_id: e.target.value, faculty_name: f?.name ?? edit.faculty_name }); }}><option value="">— choose —</option>{faculty.map((f) => <option key={f.user_id} value={f.user_id}>{f.name}</option>)}</select></F>}
            <F label="Status"><select value={edit.class_status ?? "Scheduled"} onChange={(e) => set("class_status", e.target.value)}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></F>
            <F label="Date"><input type="date" value={edit.class_date ?? ""} onChange={(e) => set("class_date", e.target.value)} /></F>
            <div className="grid grid-cols-2 gap-3"><F label="Start"><input type="time" value={edit.start_time ?? ""} onChange={(e) => set("start_time", e.target.value)} /></F><F label="End"><input type="time" value={edit.end_time ?? ""} onChange={(e) => set("end_time", e.target.value)} /></F></div>
            {(["notes_link", "video_link", "syllabus_link", "assignment_link"] as const).map((k) => <F key={k} label={k.replace("_link", " link")}><input type="url" value={edit[k] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder="https://" /></F>)}
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>)}
    </>
  );
}

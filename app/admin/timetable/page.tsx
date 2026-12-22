"use client";
import { useState } from "react";
import { api, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, useToast } from "@/components/admin/ui";

type Slot = { slot_id?: number; batch_id: number | string; weekday: number | string; start_time: string; end_time: string; subject_id: number | string | null; subject_name: string; faculty_user_id: number | string | null; faculty_name?: string | null; room: string | null; active: boolean };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hhmm = (t: string) => t.slice(0, 5);
const today = () => new Date().toISOString().slice(0, 10);
const plus = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

export default function Timetable() {
  const st = useStructure();
  const [prog, setProg] = useState(""); const [batch, setBatch] = useState("");
  const { data, loading, reload } = useApi<{ slots: Slot[] }>(batch ? `/api/admin/timetable?batch_id=${batch}` : null);
  const faculty = useApi<{ users: { user_id: number; name: string }[] }>("/api/admin/users?role=faculty").data?.users ?? [];
  const [edit, setEdit] = useState<Slot | null>(null);
  const [gen, setGen] = useState<{ from: string; to: string } | null>(null);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/timetable", edit!.slot_id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(s: Slot) { if (!confirm(`Remove ${s.subject_name} on ${DAYS[Number(s.weekday) - 1]}? (Classes already generated are kept.)`)) return; const r = await api(`/api/admin/timetable?id=${s.slot_id}`, "DELETE"); r.success ? reload() : show("error", r.message ?? "Failed"); }
  async function generate() {
    const r = await api<{ created: number; skipped: number }>("/api/admin/timetable", "POST", { action: "generate", batch_id: Number(batch), ...gen });
    if (!r.success) return show("error", r.message ?? "Failed");
    setGen(null); show("ok", `${r.created} classes created${r.skipped ? `, ${r.skipped} already existed` : ""}. They now show on students' home pages.`);
  }
  const set = (k: keyof Slot, v: any) => setEdit({ ...edit!, [k]: v });
  const slots = data?.slots ?? [];

  return (
    <>
      <PageHead title="Weekly timetable" sub="Set each batch's weekly pattern once, then generate the dated classes for any date range.">
        {batch && <><button className="btn-ghost" onClick={() => setGen({ from: today(), to: plus(28) })} disabled={!slots.length}>Generate classes…</button>
          <button className="btn-primary" onClick={() => setEdit({ batch_id: batch, weekday: 1, start_time: "17:00", end_time: "18:00", subject_id: "", subject_name: "", faculty_user_id: "", room: "", active: true })}>+ Add slot</button></>}
      </PageHead>
      <div className="mb-5 grid max-w-xl gap-3 sm:grid-cols-2">
        <ProgrammeSelect programmes={st.programmes} value={prog} allLabel="Programme…" onChange={(v) => { setProg(v); setBatch(""); }} />
        <BatchSelect batches={st.batches} programmeId={prog} value={batch} allLabel="Batch…" onChange={setBatch} />
      </div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {!batch ? <Empty>Choose a programme and batch to see or build its timetable.</Empty> : loading || !data ? <Loading /> : !slots.length ? <Empty>No slots yet. Add the weekly classes with “+ Add slot”.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((d, i) => { const day = slots.filter((s) => Number(s.weekday) === i + 1); if (!day.length) return null; return (
            <div key={d} className="card"><h3 className="mb-3 font-bold text-brand-700">{d}</h3>
              <ul className="space-y-2">{day.map((s) => (
                <li key={s.slot_id} className={`rounded-xl border border-slate-200 p-3 ${s.active ? "" : "opacity-50"}`}>
                  <div className="flex items-start justify-between gap-2"><div><div className="text-sm font-bold">{s.subject_name}</div><div className="text-xs text-slate-500">{hhmm(s.start_time)}–{hhmm(s.end_time)}{s.faculty_name && ` · ${s.faculty_name}`}{s.room && ` · ${s.room}`}</div></div>
                    <div className="flex gap-1"><button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setEdit({ ...s, start_time: hhmm(s.start_time), end_time: hhmm(s.end_time), subject_id: s.subject_id ?? "", faculty_user_id: s.faculty_user_id ?? "" })}>Edit</button><button className="btn-ghost !px-2 !py-1 text-xs !text-red-600" onClick={() => del(s)}>✕</button></div></div>
                </li>))}</ul></div>); })}
        </div>)}

      {edit && (
        <Modal title={edit.slot_id ? "Edit slot" : "Add slot"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4">
            <F label="Day"><select value={edit.weekday} onChange={(e) => set("weekday", e.target.value)}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></F>
            <div className="grid grid-cols-2 gap-3"><F label="Starts"><input type="time" required value={edit.start_time} onChange={(e) => set("start_time", e.target.value)} /></F><F label="Ends"><input type="time" required value={edit.end_time} onChange={(e) => set("end_time", e.target.value)} /></F></div>
            <F label="Subject"><select value={edit.subject_id ?? ""} onChange={(e) => { const s = st.subjects.find((x) => x.subject_id === Number(e.target.value)); setEdit({ ...edit, subject_id: e.target.value, subject_name: s?.name ?? edit.subject_name }); }}><option value="">Other (type below)…</option>{st.subjects.filter((s) => s.active).map((s) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}</select></F>
            {!edit.subject_id && <F label="Subject name"><input required value={edit.subject_name} onChange={(e) => set("subject_name", e.target.value)} /></F>}
            <F label="Faculty"><select value={edit.faculty_user_id ?? ""} onChange={(e) => set("faculty_user_id", e.target.value)}><option value="">To be assigned</option>{faculty.map((f) => <option key={f.user_id} value={f.user_id}>{f.name}</option>)}</select></F>
            <F label="Room / link"><input value={edit.room ?? ""} onChange={(e) => set("room", e.target.value)} placeholder="Room 2 or meeting link" /></F>
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>)}
      {gen && (
        <Modal title="Generate classes from the timetable" onClose={() => setGen(null)}>
          <div className="space-y-4"><p className="text-sm text-slate-600">Creates one dated class for every slot in the range. Classes that already exist (same date and start time) are skipped, so it is safe to run again.</p>
            <div className="grid grid-cols-2 gap-3"><F label="From"><input type="date" value={gen.from} onChange={(e) => setGen({ ...gen, from: e.target.value })} /></F><F label="To (max 3 months)"><input type="date" value={gen.to} onChange={(e) => setGen({ ...gen, to: e.target.value })} /></F></div>
            <div className="flex justify-end gap-3"><button className="btn-ghost" onClick={() => setGen(null)}>Cancel</button><button className="btn-primary" onClick={generate}>Generate</button></div></div>
        </Modal>)}
    </>
  );
}

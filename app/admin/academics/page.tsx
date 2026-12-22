"use client";
import { useState } from "react";
import { api, fmtDate } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, Table, Th, useToast } from "@/components/admin/ui";

type Kind = "batch" | "subject" | "year";
const TITLES: Record<Kind, string> = { batch: "Batches", subject: "Subjects", year: "Academic years" };

export default function Academics() {
  const st = useStructure();
  const [tab, setTab] = useState<Kind>("batch");
  const [edit, setEdit] = useState<Record<string, any> | null>(null);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const idKey = { batch: "batch_id", subject: "subject_id", year: "year_id" }[tab];
    const r = await api("/api/admin/academics", edit![idKey] ? "PUT" : "POST", { ...edit, type: tab });
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); st.reload();
  }
  async function del(kind: Kind, id: number, label: string) {
    if (!confirm(`Delete “${label}”? Students and classes stay, but lose this link.`)) return;
    const r = await api(`/api/admin/academics?type=${kind}&id=${id}`, "DELETE");
    r.success ? (show("ok", "Deleted"), st.reload()) : show("error", r.message ?? "Failed");
  }
  const set = (k: string, v: any) => setEdit({ ...edit, [k]: v });
  const yearName = (id: number | null) => st.years.find((y) => y.year_id === id)?.name ?? "—";
  const current = st.years.find((y) => y.is_current);

  return (
    <>
      <PageHead title="Batches, subjects & years" sub="Programme → Batch → Students. Exams, classes, homework and timetables can all be aimed at a batch.">
        <button className="btn-primary" onClick={() => setEdit(tab === "batch" ? { active: true, year_id: current?.year_id ?? "" } : tab === "subject" ? { active: true } : { is_current: false })}>+ New {tab === "year" ? "academic year" : tab}</button>
      </PageHead>
      <div className="mb-5 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">{(["batch", "subject", "year"] as Kind[]).map((k) => <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 transition ${tab === k ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{TITLES[k]}</button>)}</div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {st.loading ? <Loading /> : tab === "batch" ? (
        !st.batches.length ? <Empty>No batches yet. Create one for each programme and year, e.g. “JEE 2026-27 · Batch A”.</Empty> : (
          <Table><thead className="border-b border-slate-100"><tr><Th>Batch</Th><Th>Programme</Th><Th>Year</Th><Th>Students</Th><Th>Status</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">{st.batches.map((b) => (
              <tr key={b.batch_id}><td className="px-4 py-3"><div className="font-semibold">{b.name}</div><div className="font-mono text-xs text-slate-500">{b.code}</div></td>
                <td className="px-4 py-3 text-xs">{st.programmeName(b.programme_id)}</td><td className="px-4 py-3 text-xs">{yearName(b.year_id)}</td>
                <td className="px-4 py-3">{b.students}{b.capacity ? <span className="text-slate-400"> / {b.capacity}</span> : null}</td>
                <td className="px-4 py-3"><span className={`chip ${b.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{b.active ? "Active" : "Ended"}</span></td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit(b)}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del("batch", b.batch_id, b.name)}>✕</button></td></tr>))}</tbody></Table>)
      ) : tab === "subject" ? (
        !st.subjects.length ? <Empty>No subjects yet.</Empty> : (
          <Table><thead className="border-b border-slate-100"><tr><Th>Code</Th><Th>Subject</Th><Th>Status</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">{st.subjects.map((s) => (
              <tr key={s.subject_id}><td className="px-4 py-3 font-mono text-xs">{s.code}</td><td className="px-4 py-3 font-semibold">{s.name}</td>
                <td className="px-4 py-3"><span className={`chip ${s.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{s.active ? "Active" : "Hidden"}</span></td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit(s)}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del("subject", s.subject_id, s.name)}>✕</button></td></tr>))}</tbody></Table>)
      ) : (
        !st.years.length ? <Empty>No academic years yet.</Empty> : (
          <Table><thead className="border-b border-slate-100"><tr><Th>Year</Th><Th>From</Th><Th>To</Th><Th>Status</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">{st.years.map((y) => (
              <tr key={y.year_id}><td className="px-4 py-3 font-semibold">{y.name}</td><td className="px-4 py-3 text-xs">{fmtDate(y.start_date)}</td><td className="px-4 py-3 text-xs">{fmtDate(y.end_date)}</td>
                <td className="px-4 py-3">{y.is_current ? <span className="chip bg-emerald-100 text-emerald-700">Current</span> : <span className="chip bg-slate-100 text-slate-500">—</span>}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit(y)}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del("year", y.year_id, y.name)}>✕</button></td></tr>))}</tbody></Table>)
      )}

      {edit && (
        <Modal title={`${edit.batch_id || edit.subject_id || edit.year_id ? "Edit" : "New"} ${tab === "year" ? "academic year" : tab}`} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4">
            {tab === "batch" && <>
              <F label="Programme"><ProgrammeSelect allLabel="Choose…" programmes={st.programmes} value={edit.programme_id} onChange={(v) => set("programme_id", v)} /></F>
              <F label="Name" hint="Shown to students, e.g. JEE 2026-27 · Batch A"><input required value={edit.name ?? ""} onChange={(e) => set("name", e.target.value)} /></F>
              <div className="grid grid-cols-2 gap-3"><F label="Code" hint="Short & unique"><input required value={edit.code ?? ""} onChange={(e) => set("code", e.target.value)} /></F>
                <F label="Academic year"><select value={edit.year_id ?? ""} onChange={(e) => set("year_id", e.target.value)}><option value="">—</option>{st.years.map((y) => <option key={y.year_id} value={y.year_id}>{y.name}</option>)}</select></F></div>
              <div className="grid grid-cols-3 gap-3"><F label="Starts"><input type="date" value={edit.start_date ?? ""} onChange={(e) => set("start_date", e.target.value)} /></F><F label="Ends"><input type="date" value={edit.end_date ?? ""} onChange={(e) => set("end_date", e.target.value)} /></F><F label="Seats"><input type="number" min={1} value={edit.capacity ?? ""} onChange={(e) => set("capacity", e.target.value)} /></F></div>
              <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.active ?? true} onChange={(e) => set("active", e.target.checked)} /> Active (untick when the batch has ended)</label></>}
            {tab === "subject" && <>
              <F label="Name"><input required value={edit.name ?? ""} onChange={(e) => set("name", e.target.value)} /></F>
              <F label="Code"><input required value={edit.code ?? ""} onChange={(e) => set("code", e.target.value)} /></F>
              <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.active ?? true} onChange={(e) => set("active", e.target.checked)} /> Active</label></>}
            {tab === "year" && <>
              <F label="Name" hint="e.g. 2026-27"><input required value={edit.name ?? ""} onChange={(e) => set("name", e.target.value)} /></F>
              <div className="grid grid-cols-2 gap-3"><F label="Starts"><input required type="date" value={edit.start_date ?? ""} onChange={(e) => set("start_date", e.target.value)} /></F><F label="Ends"><input required type="date" value={edit.end_date ?? ""} onChange={(e) => set("end_date", e.target.value)} /></F></div>
              <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={!!edit.is_current} onChange={(e) => set("is_current", e.target.checked)} /> This is the current year</label></>}
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>)}
    </>
  );
}

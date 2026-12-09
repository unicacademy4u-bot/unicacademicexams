"use client";
import { useState } from "react";
import { api, fmtDate, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, Table, Th, useToast } from "@/components/admin/ui";

type T = { id: number; title: string; task_type: string | null; subject: string | null; total_marks: number | null; due_date: string | null; due_time: string | null; attachment_link: string | null; description: string | null; programme_id: number | null; batch_id: number | null; submitted: number; graded: number };

export default function Tasks() {
  const { data, loading, reload } = useApi<{ tasks: T[] }>("/api/admin/tasks");
  const st = useStructure(); const progs = st.programmes;
  const pname = (t: T) => (t.batch_id ? st.batchName(t.batch_id) : t.programme_id ? st.programmeName(t.programme_id) : "Everyone");
  const [edit, setEdit] = useState<Partial<T> | null>(null);
  const [view, setView] = useState<number | null>(null);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/tasks", edit!.id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(t: T) {
    if (!confirm(`Delete “${t.title}” and all its submissions?`)) return;
    const r = await api(`/api/admin/tasks?id=${t.id}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Only admins can delete tasks");
  }
  const set = (k: keyof T, v: any) => setEdit({ ...edit, [k]: v });

  return (
    <>
      <PageHead title="Homework & tasks" sub="Assignments for a batch or programme. Students submit a link or text; you grade it here.">
        <button className="btn-primary" onClick={() => setEdit({ task_type: "Assignment" })}>+ New task</button>
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.tasks?.length ? <Empty>No tasks yet.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th>Task</Th><Th>For</Th><Th>Due</Th><Th>Submitted</Th><Th>Graded</Th><Th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.tasks.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3"><div className="font-semibold">{t.title}</div><div className="text-xs text-slate-500">{[t.task_type, t.subject, t.total_marks && `${t.total_marks} marks`].filter(Boolean).join(" · ")}</div></td>
                <td className="px-4 py-3 text-xs">{pname(t)}</td>
                <td className="px-4 py-3 text-xs">{fmtDate(t.due_date)}</td>
                <td className="px-4 py-3">{t.submitted}</td>
                <td className="px-4 py-3"><span className={t.submitted - t.graded ? "font-semibold text-amber-600" : "text-emerald-600"}>{t.graded}/{t.submitted}</span></td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-primary !px-3 !py-1.5" onClick={() => setView(t.id)}>Submissions</button> <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit(t)}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(t)}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {edit && (
        <Modal wide title={edit.id ? "Edit task" : "New task"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><F label="Title"><input required value={edit.title ?? ""} onChange={(e) => set("title", e.target.value)} /></F></div>
            <F label="Type"><select value={edit.task_type ?? "Assignment"} onChange={(e) => set("task_type", e.target.value)}>{["Assignment", "Homework", "Project", "Practice set"].map((x) => <option key={x}>{x}</option>)}</select></F>
            <F label="Subject"><input value={edit.subject ?? ""} onChange={(e) => set("subject", e.target.value)} /></F>
            <F label="Programme" hint="Blank = every student"><ProgrammeSelect allLabel="Everyone" programmes={progs} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v ? Number(v) : null, batch_id: null })} /></F>
            <F label="Batch" hint="Optional — one batch only"><BatchSelect allLabel="All batches" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => set("batch_id", v ? Number(v) : null)} /></F>
            <F label="Total marks"><input type="number" min={0} value={edit.total_marks ?? ""} onChange={(e) => set("total_marks", e.target.value)} /></F>
            <F label="Due date"><input type="date" value={edit.due_date ?? ""} onChange={(e) => set("due_date", e.target.value)} /></F>
            <F label="Due time"><input type="time" value={edit.due_time?.slice(0, 5) ?? ""} onChange={(e) => set("due_time", e.target.value)} /></F>
            <div className="sm:col-span-2"><F label="Attachment link"><input type="url" value={edit.attachment_link ?? ""} onChange={(e) => set("attachment_link", e.target.value)} placeholder="https://" /></F></div>
            <div className="sm:col-span-2"><F label="Instructions"><textarea rows={3} value={edit.description ?? ""} onChange={(e) => set("description", e.target.value)} /></F></div>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>
      )}
      {view !== null && <Submissions id={view} onClose={() => { setView(null); reload(); }} />}
    </>
  );
}

function Submissions({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, loading, reload } = useApi<any>(`/api/admin/tasks?task_id=${id}`);
  const [local, setLocal] = useState<Record<number, { marks: string; feedback: string }>>({});
  const { toast, show } = useToast();
  async function grade(s: any) {
    const g = local[s.id] ?? { marks: s.marks_obtained ?? "", feedback: s.feedback ?? "" };
    const r = await api("/api/admin/tasks", "PUT", { grade: { submission_id: s.id, marks_obtained: g.marks, feedback: g.feedback } });
    r.success ? (show("ok", "Graded"), reload()) : show("error", r.message ?? "Failed");
  }
  return (
    <Modal wide title={data?.task?.title ?? "Submissions"} onClose={onClose}>
      {toast && <div className="mb-3"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : (
        <div className="space-y-3">
          {!data.submissions.length && <p className="text-sm text-slate-500">Nothing submitted yet.</p>}
          {data.submissions.map((s: any) => {
            const g = local[s.id] ?? { marks: s.marks_obtained ?? "", feedback: s.feedback ?? "" };
            return (
              <div key={s.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="font-semibold">{s.name}</span> <span className="text-xs text-slate-500">{s.std_id} · {fmtDate(s.submitted_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>{s.graded_at && <span className="chip bg-emerald-100 text-emerald-700">Graded</span>}</div>
                {s.submission_link && <a href={s.submission_link} target="_blank" rel="noreferrer" className="mt-2 block break-all text-sm font-semibold text-brand-600 hover:underline">{s.submission_link} ↗</a>}
                {s.submission_text && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{s.submission_text}</p>}
                <div className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr_auto]">
                  <input type="number" min={0} max={data.task?.total_marks ?? undefined} placeholder={`Marks${data.task?.total_marks ? ` /${data.task.total_marks}` : ""}`} value={g.marks} onChange={(e) => setLocal({ ...local, [s.id]: { ...g, marks: e.target.value } })} />
                  <input placeholder="Feedback" value={g.feedback} onChange={(e) => setLocal({ ...local, [s.id]: { ...g, feedback: e.target.value } })} />
                  <button className="btn-primary" onClick={() => grade(s)}>Save</button>
                </div>
              </div>
            );
          })}
          {data.pending.length > 0 && <p className="text-xs text-slate-500"><b>Not submitted ({data.pending.length}):</b> {data.pending.map((p: any) => p.name).join(", ")}</p>}
        </div>
      )}
    </Modal>
  );
}

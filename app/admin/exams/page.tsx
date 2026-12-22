"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, fmtDate, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, Table, Th, useToast } from "@/components/admin/ui";

type E = { exam_module: string; exam_name: string; programme_id: number | null; batch_id: number | null; shuffle_questions?: boolean; active: boolean; duration_sec: number; total_questions: number; start_time: string | null; password: string | null; instructions: string[] | string; hasPaper: boolean; key: { published: boolean; processed_count: number | null } | null; submissions: number; results: number };

const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function Exams() {
  const router = useRouter();
  const { data, loading, reload } = useApi<{ exams: E[] }>("/api/admin/exams");
  const st = useStructure(); const progs = st.programmes;
  const [edit, setEdit] = useState<Partial<E> & { isNew?: boolean } | null>(null);
  const { toast, show } = useToast();
  const pname = (x: { programme_id: number | null; batch_id: number | null }) => (x.batch_id ? st.batchName(x.batch_id) : x.programme_id ? st.programmeName(x.programme_id) : "Everyone");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...edit, start_time: edit!.start_time ? new Date(edit!.start_time).toISOString() : null };
    const r = await api<{ hasPaper: boolean }>("/api/admin/exams", edit!.isNew ? "POST" : "PUT", body);
    if (!r.success) return show("error", r.message ?? "Failed");
    if (edit!.isNew) { router.push(`/admin/exams/${String(edit!.exam_module).trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_")}/paper`); return; } // next step: add the question paper
    setEdit(null); show("ok", "Saved"); reload();
  }
  const toggle = async (x: E) => { const r = await api("/api/admin/exams", "PUT", { exam_module: x.exam_module, active: !x.active }); r.success ? reload() : show("error", r.message ?? "Failed"); };
  async function del(x: E) {
    if (!confirm(`Delete “${x.exam_name}” with its key and processed results? Raw student submissions are kept.`)) return;
    const r = await api(`/api/admin/exams?module=${x.exam_module}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed");
  }

  return (
    <>
      <PageHead title="Exams & results" sub="Schedule tests, open/close them, then upload the key to produce results.">
        <button className="btn-ghost" onClick={async () => { show("ok", "Processing every exam that has a key…"); const r = await api<{ total: number; exams: any[] }>("/api/admin/process-all", "POST"); r.success ? (show("ok", `Done — ${r.total} results written across ${r.exams.length} exams.`), reload()) : show("error", r.message ?? "Failed"); }}>Process all results</button>
        <button className="btn-primary" onClick={() => setEdit({ isNew: true, active: false, shuffle_questions: true, duration_sec: 5400, total_questions: 0, instructions: "" })}>+ New exam</button>
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.exams?.length ? <Empty>No exams yet.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th>Exam</Th><Th>For</Th><Th>Submissions</Th><Th>Key / results</Th><Th>Status</Th><Th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.exams.map((x) => (
              <tr key={x.exam_module}>
                <td className="px-4 py-3"><div className="font-semibold">{x.exam_name}</div><div className="text-xs text-slate-500">{x.exam_module} · {fmtDate(x.start_time)} · {Math.round(x.duration_sec / 60)} min · {x.total_questions} Q{!x.hasPaper && <span className="ml-2 font-semibold text-red-600">no question paper yet</span>}</div></td>
                <td className="px-4 py-3 text-xs">{pname(x)}</td>
                <td className="px-4 py-3">{x.submissions}</td>
                <td className="px-4 py-3 text-xs">{x.key ? <><span className="chip bg-emerald-100 text-emerald-700">Key ✓</span> <span className="text-slate-500">{x.results} results · {x.key.published ? "published" : "hidden"}</span></> : <span className="chip bg-amber-100 text-amber-700">No key yet</span>}</td>
                <td className="px-4 py-3"><button onClick={() => toggle(x)} className={`chip cursor-pointer ${x.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`} title="Click to open/close">{x.active ? "● Open" : "Closed"}</button></td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {x.hasPaper && <><Link href={`/admin/exams/${x.exam_module}/preview`} className="btn-ghost !px-3 !py-1.5">Preview</Link>{" "}</>}<Link href={`/admin/exams/${x.exam_module}/paper`} className={`!px-3 !py-1.5 ${x.hasPaper ? "btn-ghost" : "btn bg-red-600 text-white hover:bg-red-700"}`}>{x.hasPaper ? "Edit paper" : "Add paper"}</Link>{" "}<Link href={`/admin/exams/${x.exam_module}`} className="btn-primary !px-3 !py-1.5">Key &amp; results</Link>{" "}
                  <button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...x, start_time: toLocal(x.start_time) as any, instructions: (x.instructions as string[]).join("\n") })}>Edit</button>{" "}
                  <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(x)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {edit && (
        <Modal wide title={edit.isNew ? "New exam" : "Edit exam"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <F label="Exam code" hint="Matches the paper folder, e.g. UNIC_TEST_PCM10">{edit.isNew ? <input required value={edit.exam_module ?? ""} onChange={(e) => setEdit({ ...edit, exam_module: e.target.value })} /> : <input disabled value={edit.exam_module} />}</F>
            <F label="Exam name"><input required value={edit.exam_name ?? ""} onChange={(e) => setEdit({ ...edit, exam_name: e.target.value })} /></F>
            <F label="Programme" hint="Only these students see the exam"><ProgrammeSelect allLabel="All programmes" programmes={progs} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v ? Number(v) : null, batch_id: null })} /></F>
            <F label="Batch" hint="Optional — one batch only"><BatchSelect allLabel="All batches" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => setEdit({ ...edit, batch_id: v ? Number(v) : null })} /></F>
            <F label="Date & time"><input type="datetime-local" value={(edit.start_time as string) ?? ""} onChange={(e) => setEdit({ ...edit, start_time: e.target.value as any })} /></F>
            <F label="Duration (minutes)"><input type="number" min={1} required value={Math.round((edit.duration_sec ?? 0) / 60)} onChange={(e) => setEdit({ ...edit, duration_sec: Number(e.target.value) * 60 })} /></F>
            <F label="Total questions"><input type="number" min={0} value={edit.total_questions ?? 0} onChange={(e) => setEdit({ ...edit, total_questions: Number(e.target.value) })} /></F>
            <F label="Exam password" hint="Blank = no password"><input value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="off" /></F>
            <label className="flex items-center gap-2 self-end !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={!!edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Open for students now</label>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700 sm:col-span-2"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.shuffle_questions ?? true} onChange={(e) => setEdit({ ...edit, shuffle_questions: e.target.checked })} /> <span><b>Shuffle question order for each student</b> — stops copying from a neighbour (sections stay in order; results always use the original numbers)</span></label>
            <div className="sm:col-span-2"><F label="Instructions (one per line)"><textarea rows={5} value={edit.instructions as string} onChange={(e) => setEdit({ ...edit, instructions: e.target.value })} /></F></div>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>
      )}
    </>
  );
}

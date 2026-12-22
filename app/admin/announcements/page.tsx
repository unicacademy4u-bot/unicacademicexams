"use client";
import { useState } from "react";
import { api, fmtDate, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, useToast } from "@/components/admin/ui";

type A = { id?: number; title: string; body: string; programme_id: number | string | null; batch_id: number | string | null; pinned: boolean; publish_at: string | null; expires_at: string | null; created_by?: string; created_by_id?: number | null };
const local = (iso: string | null | undefined) => { if (!iso) return ""; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function Announcements() {
  const { data, loading, reload } = useApi<{ announcements: A[]; me: number; role: string }>("/api/admin/announcements");
  const st = useStructure();
  const [edit, setEdit] = useState<A | null>(null);
  const { toast, show } = useToast();
  const target = (a: A) => (a.batch_id ? st.batchName(Number(a.batch_id)) : a.programme_id ? st.programmeName(Number(a.programme_id)) : "Everyone");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...edit, publish_at: edit!.publish_at ? new Date(edit!.publish_at).toISOString() : undefined, expires_at: edit!.expires_at ? new Date(edit!.expires_at).toISOString() : null };
    const r = await api("/api/admin/announcements", edit!.id ? "PUT" : "POST", body);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Published"); reload();
  }
  async function del(a: A) { if (!confirm(`Delete “${a.title}”?`)) return; const r = await api(`/api/admin/announcements?id=${a.id}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed"); }
  const set = (k: keyof A, v: any) => setEdit({ ...edit!, [k]: v });
  const now = Date.now();

  return (
    <>
      <PageHead title="Announcements" sub="Notices appear on every targeted student's home page, with a NEW tag.">
        <button className="btn-primary" onClick={() => setEdit({ title: "", body: "", programme_id: "", batch_id: "", pinned: false, publish_at: null, expires_at: null })}>+ New announcement</button>
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.announcements?.length ? <Empty>No announcements yet.</Empty> : (
        <ul className="space-y-3">{data.announcements.map((a) => {
          const live = new Date(a.publish_at ?? 0).getTime() <= now && (!a.expires_at || new Date(a.expires_at).getTime() > now);
          const mine = a.created_by_id === data.me;
          return (
            <li key={a.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><div className="flex flex-wrap items-center gap-2"><span className="font-bold">{a.pinned && "📌 "}{a.title}</span><span className="chip bg-brand-50 text-brand-700">{target(a)}</span><span className={`chip ${live ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{live ? "Live" : new Date(a.publish_at ?? 0).getTime() > now ? "Scheduled" : "Expired"}</span></div>
                  <div className="mt-0.5 text-xs text-slate-500">{a.created_by} · {fmtDate(a.publish_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{a.expires_at && ` · until ${fmtDate(a.expires_at)}`}</div></div>
                {(mine || data.role === "admin") && <div className="flex gap-2"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...a, publish_at: local(a.publish_at), expires_at: local(a.expires_at) })}>Edit</button><button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(a)}>✕</button></div>}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{a.body}</p>
            </li>);
        })}</ul>)}
      {edit && (
        <Modal wide title={edit.id ? "Edit announcement" : "New announcement"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><F label="Title"><input required maxLength={200} value={edit.title} onChange={(e) => set("title", e.target.value)} /></F></div>
            <div className="sm:col-span-2"><F label="Message"><textarea required rows={5} value={edit.body} onChange={(e) => set("body", e.target.value)} /></F></div>
            <F label="Programme" hint="Blank = everyone"><ProgrammeSelect allLabel="Everyone" programmes={st.programmes} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v, batch_id: "" })} /></F>
            <F label="Batch" hint="Optional — narrows to one batch"><BatchSelect allLabel="All batches" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => set("batch_id", v)} /></F>
            <F label="Show from" hint="Blank = now"><input type="datetime-local" value={edit.publish_at ?? ""} onChange={(e) => set("publish_at", e.target.value)} /></F>
            <F label="Hide after" hint="Blank = stays up"><input type="datetime-local" value={edit.expires_at ?? ""} onChange={(e) => set("expires_at", e.target.value)} /></F>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700 sm:col-span-2"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.pinned} onChange={(e) => set("pinned", e.target.checked)} /> Pin to the top of the student home</label>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Publish</button></div>
          </form>
        </Modal>)}
    </>
  );
}

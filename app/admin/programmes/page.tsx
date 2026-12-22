"use client";
import { useState } from "react";
import Link from "next/link";
import { api, useApi } from "@/lib/client";
import { Empty, F, Loading, Modal, Notice, PageHead, Table, Th, useToast } from "@/components/admin/ui";

type P = { programme_id: number; code: string; name: string; description: string | null; active: boolean; students: number };

export default function Programmes() {
  const { data, loading, reload } = useApi<{ programmes: P[] }>("/api/admin/programmes");
  const [edit, setEdit] = useState<Partial<P> | null>(null);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/programmes", edit!.programme_id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(p: P) {
    if (!confirm(`Delete “${p.name}”? Its ${p.students} student(s) stay but lose this programme.`)) return;
    const r = await api(`/api/admin/programmes?id=${p.programme_id}`, "DELETE");
    r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed");
  }

  return (
    <>
      <PageHead title="Programmes" sub="Group students (JEE, NEET…). Exams, classes and tasks can be targeted to a programme.">
        <button className="btn-primary" onClick={() => setEdit({ active: true })}>+ New programme</button>
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.programmes?.length ? <Empty>No programmes yet.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th>Code</Th><Th>Name</Th><Th>Students</Th><Th>Status</Th><Th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.programmes.map((p) => (
              <tr key={p.programme_id}>
                <td className="px-4 py-3 font-mono text-xs">{p.code}</td>
                <td className="px-4 py-3"><div className="font-semibold">{p.name}</div><div className="text-xs text-slate-500">{p.description}</div></td>
                <td className="px-4 py-3"><Link className="font-semibold text-brand-600 hover:underline" href={`/admin/users?programme_id=${p.programme_id}`}>{p.students}</Link></td>
                <td className="px-4 py-3"><span className={`chip ${p.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{p.active ? "Active" : "Inactive"}</span></td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit(p)}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(p)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {edit && (
        <Modal title={edit.programme_id ? "Edit programme" : "New programme"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4">
            {!edit.programme_id && <F label="Code" hint="Short, e.g. JEE_FOUNDATION"><input required value={edit.code ?? ""} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></F>}
            <F label="Name"><input required value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></F>
            <F label="Description"><textarea rows={2} value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></F>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.active ?? true} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>
      )}
    </>
  );
}

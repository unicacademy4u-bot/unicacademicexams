"use client";
import { useEffect, useState } from "react";
import { api, fmtDate, useApi } from "@/lib/client";
import { inr } from "@/lib/fees";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, useToast } from "@/components/admin/ui";

type Inst = { label: string; amount: string | number; due_date: string | null };
type Plan = { plan_id?: number; name: string; programme_id: number | string | null; batch_id: number | string | null; year_id: number | string | null; installments: Inst[]; total_amount?: number; description: string | null; active: boolean; assigned?: number };

export default function Plans() {
  const { data, loading, reload } = useApi<{ plans: Plan[] }>("/api/admin/fees/plans");
  const st = useStructure();
  const [edit, setEdit] = useState<Plan | null>(null);
  const [assign, setAssign] = useState<{ plan: Plan; programme_id: string; batch_id: string; preview?: { students: number; willCreate: number; alreadyHave: number } } | null>(null);
  const { toast, show } = useToast();
  const total = (edit?.installments ?? []).reduce((s, i) => s + (Number(i.amount) || 0), 0);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/fees/plans", edit!.plan_id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(p: Plan) { if (!confirm(`Delete the plan “${p.name}”? Students keep the instalments already created from it.`)) return; const r = await api(`/api/admin/fees/plans?id=${p.plan_id}`, "DELETE"); r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed"); }

  // live count of who would receive the plan
  useEffect(() => {
    if (!assign || (!assign.batch_id && !assign.programme_id)) return;
    let live = true;
    api<any>("/api/admin/fees/plans/assign", "POST", { plan_id: assign.plan.plan_id, batch_id: assign.batch_id || undefined, programme_id: assign.batch_id ? undefined : assign.programme_id || undefined, preview: true })
      .then((r) => live && setAssign((a) => (a ? { ...a, preview: r.success ? r : undefined } : a)));
    return () => { live = false; };
  }, [assign?.batch_id, assign?.programme_id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function doAssign() {
    const r = await api<any>("/api/admin/fees/plans/assign", "POST", { plan_id: assign!.plan.plan_id, batch_id: assign!.batch_id || undefined, programme_id: assign!.batch_id ? undefined : assign!.programme_id || undefined });
    if (!r.success) return show("error", r.message ?? "Failed");
    setAssign(null); show("ok", `Assigned to ${r.students} students — ${r.created} instalments created${r.alreadyHave ? `, ${r.alreadyHave} already had it` : ""}.`); reload();
  }
  const setInst = (i: number, k: keyof Inst, v: string) => setEdit({ ...edit!, installments: edit!.installments.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });

  return (
    <>
      <PageHead title="Fee plans" sub="A plan is a named list of instalments (e.g. JEE 2026-27 · Full fee). Assign it to a whole batch in one click.">
        <button className="btn-primary" onClick={() => setEdit({ name: "", programme_id: "", batch_id: "", year_id: st.years.find((y) => y.is_current)?.year_id ?? "", installments: [{ label: "Term 1", amount: "", due_date: "" }], description: "", active: true })}>+ New plan</button>
      </PageHead>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}
      {loading || !data ? <Loading /> : !data.plans?.length ? <Empty>No fee plans yet. Create one, then assign it to a batch.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.plans.map((p) => (
            <article key={p.plan_id} className={`card ${p.active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-3"><div><h3 className="font-bold">{p.name}</h3><div className="text-xs text-slate-500">{[p.batch_id ? st.batchName(Number(p.batch_id)) : p.programme_id ? st.programmeName(Number(p.programme_id)) : "Any programme"].join("")} · {p.assigned} student{p.assigned === 1 ? "" : "s"} assigned</div></div><div className="text-right"><div className="text-xl font-extrabold text-brand-700">{inr(Number(p.total_amount))}</div>{!p.active && <span className="chip bg-slate-100 text-slate-500">Inactive</span>}</div></div>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">{p.installments.map((i) => <li key={i.label} className="flex justify-between py-1.5"><span>{i.label}<span className="ml-2 text-xs text-slate-400">{i.due_date ? "due " + fmtDate(i.due_date) : ""}</span></span><b>{inr(Number(i.amount))}</b></li>)}</ul>
              <div className="mt-4 flex gap-2"><button className="btn-primary !py-2" onClick={() => setAssign({ plan: p, programme_id: String(p.programme_id ?? ""), batch_id: String(p.batch_id ?? "") })}>Assign to students…</button><button className="btn-ghost !py-2" onClick={() => setEdit({ ...p, programme_id: p.programme_id ?? "", batch_id: p.batch_id ?? "", year_id: p.year_id ?? "" })}>Edit</button><button className="btn-ghost !py-2 !text-red-600" onClick={() => del(p)}>✕</button></div>
            </article>))}
        </div>)}

      {edit && (
        <Modal wide title={edit.plan_id ? "Edit plan" : "New fee plan"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><F label="Plan name"><input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. JEE 2026-27 · Full fee" /></F></div>
              <F label="Programme" hint="Suggestion only — you choose who gets it when assigning"><ProgrammeSelect allLabel="Any" programmes={st.programmes} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v, batch_id: "" })} /></F>
              <F label="Batch"><BatchSelect allLabel="Any batch" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => setEdit({ ...edit, batch_id: v })} /></F>
            </div>
            <div>
              <label>Instalments</label>
              <div className="space-y-2">{edit.installments.map((x, i) => (
                <div key={i} className="grid grid-cols-[1fr_8rem_9rem_auto] items-center gap-2"><input required placeholder="Name" value={x.label} onChange={(e) => setInst(i, "label", e.target.value)} /><input required type="number" min="1" step="0.01" placeholder="₹" value={x.amount} onChange={(e) => setInst(i, "amount", e.target.value)} /><input type="date" value={x.due_date ?? ""} onChange={(e) => setInst(i, "due_date", e.target.value)} /><button type="button" className="px-2 text-slate-400 hover:text-red-500" onClick={() => setEdit({ ...edit, installments: edit.installments.filter((_, j) => j !== i) })} aria-label="Remove">✕</button></div>))}</div>
              <div className="mt-2 flex items-center justify-between"><button type="button" className="btn-ghost !py-1.5" onClick={() => setEdit({ ...edit, installments: [...edit.installments, { label: `Term ${edit.installments.length + 1}`, amount: "", due_date: "" }] })}>+ Add instalment</button><span className="text-sm font-bold">Total {inr(total)}</span></div>
            </div>
            <F label="Description"><input value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></F>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active</label>
            {edit.plan_id && <Notice kind="info">Editing a plan does not change what students were already assigned.</Notice>}
            <div className="flex justify-end gap-3"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save plan</button></div>
          </form>
        </Modal>)}

      {assign && (
        <Modal title={`Assign “${assign.plan.name}”`} onClose={() => setAssign(null)}>
          <div className="space-y-4">
            <ProgrammeSelect allLabel="Programme…" programmes={st.programmes} value={assign.programme_id} onChange={(v) => setAssign({ ...assign, programme_id: v, batch_id: "", preview: undefined })} />
            <BatchSelect allLabel="Whole programme" batches={st.batches} programmeId={assign.programme_id} value={assign.batch_id} onChange={(v) => setAssign({ ...assign, batch_id: v, preview: undefined })} />
            {assign.preview && <Notice kind="info">{assign.preview.students} active students match · {assign.preview.willCreate} instalments will be created{assign.preview.alreadyHave ? ` · ${assign.preview.alreadyHave} already have this plan (skipped)` : ""}.</Notice>}
            <div className="flex justify-end gap-3"><button className="btn-ghost" onClick={() => setAssign(null)}>Cancel</button><button className="btn-primary" disabled={!assign.preview || assign.preview.willCreate === 0} onClick={doAssign}>Assign</button></div>
          </div>
        </Modal>)}
    </>
  );
}

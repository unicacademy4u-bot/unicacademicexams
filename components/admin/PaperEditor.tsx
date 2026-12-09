"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import PdfCropper, { type Box } from "./PdfCropper";
import { Loading, Notice } from "./ui";

type Q = { key: string; type: "MCQ" | "MSQ" | "NAT"; section: string; options: string; preview: string | null; blob?: Blob; image_id?: number | null; box?: Box };
let seq = 0; const newKey = () => `q${Date.now()}_${seq++}`;

const blobToBase64 = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(b); });

/** Keep uploads small enough for the server: re-encode big or unusual images as JPEG ≤ 1600 px wide. */
async function prepareImage(file: File): Promise<Blob> {
  if (["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 2_500_000) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / bmp.width);
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), "image/jpeg", 0.88));
}

export default function PaperEditor({ module }: { module: string }) {
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<{ name: string; active: boolean; legacy: boolean } | null>(null);
  const [qs, setQs] = useState<Q[]>([]);
  const [tab, setTab] = useState<"pdf" | "images">("pdf");
  const [def, setDef] = useState({ type: "MCQ" as Q["type"], section: "Maths", options: "1,2,3,4" });
  const [bulk, setBulk] = useState({ from: 1, to: 1, type: "MCQ" as Q["type"], section: "", options: "" });
  const [msg, setMsg] = useState<{ kind: "error" | "ok" | "info"; text: string } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [saved, setSaved] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    (async () => {
      const r = await api<any>(`/api/admin/exams/${module}/paper`);
      if (!r.success) { setMsg({ kind: "error", text: r.message ?? "Could not load" }); setLoading(false); return; }
      setMeta({ name: r.exam.name, active: r.exam.active, legacy: r.legacy });
      if (!r.legacy) setQs(r.questions.map((q: any) => ({ key: newKey(), type: q.type, section: q.section, options: (q.options ?? []).join(","), image_id: q.image_id, preview: q.image_id ? `/api/exams/${module}/image/${q.q_no}` : null })));
      setLoading(false);
    })();
    return () => urls.current.forEach(URL.revokeObjectURL);
  }, [module]);

  const add = (blob: Blob, box?: Box) => {
    const preview = URL.createObjectURL(blob); urls.current.push(preview);
    setSaved(false);
    setQs((x) => [...x, { key: newKey(), type: def.type, section: def.section || "General", options: def.type === "NAT" ? "" : def.options, preview, blob, box }]);
  };
  const upd = (key: string, p: Partial<Q>) => { setSaved(false); setQs((x) => x.map((q) => (q.key === key ? { ...q, ...p } : q))); };
  const move = (i: number, d: number) => { setSaved(false); setQs((x) => { const y = [...x]; const j = i + d; if (j < 0 || j >= y.length) return y; [y[i], y[j]] = [y[j], y[i]]; return y; }); };
  const remove = (i: number) => { setSaved(false); setQs((x) => x.filter((_, j) => j !== i)); };

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files].filter((f) => f.type.startsWith("image/")).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    for (const f of list) { try { add(await prepareImage(f)); } catch { setMsg({ kind: "error", text: `Could not read ${f.name}` }); } }
  }
  async function replaceImage(key: string, f?: File) {
    if (!f) return; const b = await prepareImage(f); const preview = URL.createObjectURL(b); urls.current.push(preview);
    upd(key, { blob: b, preview, image_id: null, box: undefined });
  }
  function applyBulk() {
    setSaved(false);
    setQs((x) => x.map((q, i) => i + 1 >= bulk.from && i + 1 <= bulk.to ? { ...q, type: bulk.type, ...(bulk.section && { section: bulk.section }), options: bulk.type === "NAT" ? "" : bulk.options || (q.options || "1,2,3,4") } : q));
  }

  const shown = useMemo(() => qs.flatMap((q, i) => (q.box ? [{ ...q.box, key: q.key, label: String(i + 1) }] : [])), [qs]);
  const sections = useMemo(() => [...new Set(qs.map((q) => q.section))], [qs]);

  async function save() {
    setMsg(null);
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      if (!q.preview) { setMsg({ kind: "error", text: `Question ${i + 1} has no image.` }); return; }
      if (q.type !== "NAT") { const o = q.options.split(",").map((s) => s.trim()).filter(Boolean); if (o.length < 2 || new Set(o).size !== o.length) { setMsg({ kind: "error", text: `Question ${i + 1}: options must be 2 or more different values like 1,2,3,4` }); return; } }
    }
    if (meta?.active && !confirm("This exam is OPEN. Changing the paper now can disturb students who are writing it. Save anyway?")) return;
    const todo = qs.map((q, i) => ({ q, i })).filter(({ q }) => q.blob && !q.image_id);
    setProgress({ done: 0, total: todo.length });
    const ids: Record<string, number> = {}; let done = 0; let failed = "";
    const queue = [...todo];
    await Promise.all([0, 1, 2].map(async () => {
      while (queue.length && !failed) {
        const { q, i } = queue.shift()!;
        const r = await api<{ image_id: number }>(`/api/admin/exams/${module}/paper/image`, "POST", { data: await blobToBase64(q.blob!), mime: q.blob!.type || "image/jpeg" });
        if (!r.success) { failed = `Question ${i + 1} image: ${r.message}`; return; }
        ids[q.key] = r.image_id; setProgress({ done: ++done, total: todo.length });
      }
    }));
    if (failed) { setProgress(null); setMsg({ kind: "error", text: `${failed}. Nothing was changed — press Save to retry.` }); return; }

    const r = await api<{ message: string }>(`/api/admin/exams/${module}/paper`, "PUT", {
      questions: qs.map((q) => ({ type: q.type, section: q.section, options: q.type === "NAT" ? [] : q.options.split(",").map((s) => s.trim()).filter(Boolean), image_id: ids[q.key] ?? q.image_id })),
    });
    setProgress(null);
    if (!r.success) return setMsg({ kind: "error", text: r.message ?? "Save failed" });
    setMsg({ kind: "ok", text: r.message });
    setSaved(true);
    // reload so ids/previews come from the server (and uploaded blobs are released)
    const again = await api<any>(`/api/admin/exams/${module}/paper`);
    if (again.success) setQs(again.questions.map((q: any) => ({ key: newKey(), type: q.type, section: q.section, options: (q.options ?? []).join(","), image_id: q.image_id, preview: q.image_id ? `/api/exams/${module}/image/${q.q_no}?v=${Date.now()}` : null })));
  }

  if (loading) return <Loading />;
  return (
    <div className="space-y-6">
      {meta?.legacy && <Notice kind="info">This exam&apos;s paper is still stored as files in the repo. Run <code>npm run setup</code> to import it into the database — or build a new paper below, which will replace it.</Notice>}
      {meta?.active && <Notice kind="info">This exam is open to students right now. Saving a new paper while students are writing is risky.</Notice>}
      {msg && <Notice kind={msg.kind}>{msg.text} {msg.kind === "ok" && <Link className="ml-1 font-bold underline" href={`/admin/exams/${module}`}>Next: upload the answer key →</Link>}</Notice>}

      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
            {([["pdf", "Crop from PDF"], ["images", "Upload images"]] as const).map(([id, l]) => <button key={id} onClick={() => setTab(id)} className={`rounded-lg px-4 py-1.5 transition ${tab === id ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{l}</button>)}
          </div>
          <div className="flex flex-wrap items-end gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wide text-slate-500">New questions get:</span>
            <select className="!w-auto !py-1.5" value={def.type} onChange={(e) => setDef({ ...def, type: e.target.value as Q["type"] })}><option value="MCQ">MCQ</option><option value="MSQ">Multi-correct</option><option value="NAT">Numerical</option></select>
            <input className="!w-28 !py-1.5" list="sections" placeholder="Section" value={def.section} onChange={(e) => setDef({ ...def, section: e.target.value })} />
            {def.type !== "NAT" && <input className="!w-24 !py-1.5" value={def.options} onChange={(e) => setDef({ ...def, options: e.target.value })} aria-label="Options" />}
          </div>
        </div>
        <datalist id="sections">{["Maths", "Physics", "Chemistry", "Biology", ...sections].map((s) => <option key={s} value={s} />)}</datalist>

        {tab === "pdf" ? <PdfCropper onCrop={(b, box) => add(b, box)} shown={shown} /> : (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 hover:bg-slate-50">
            <b className="text-brand-700">Choose the question images</b>
            <span>One image per question. They are added in file-name order (1.png, 2.png, 10.png …).</span>
            <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          </label>
        )}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Questions <span className="text-sm font-normal text-slate-500">({qs.length}{sections.length ? ` · ${sections.map((s) => `${s} ${qs.filter((q) => q.section === s).length}`).join(" · ")}` : ""})</span></h2>
          {qs.length > 0 && <button className="btn-ghost !py-2 !text-red-600" onClick={() => confirm("Remove all questions from this editor? (Nothing is saved until you press Save.)") && (setQs([]), setSaved(false))}>Clear all</button>}
        </div>

        {qs.length > 1 && (
          <div className="card mb-4 flex flex-wrap items-end gap-3 !py-3 text-xs">
            <span className="font-semibold uppercase tracking-wide text-slate-500">Set for Q</span>
            <input type="number" min={1} max={qs.length} className="!w-16 !py-1.5" value={bulk.from} onChange={(e) => setBulk({ ...bulk, from: Number(e.target.value) })} aria-label="From question" /> to
            <input type="number" min={1} max={qs.length} className="!w-16 !py-1.5" value={bulk.to} onChange={(e) => setBulk({ ...bulk, to: Number(e.target.value) })} aria-label="To question" />
            <select className="!w-auto !py-1.5" value={bulk.type} onChange={(e) => setBulk({ ...bulk, type: e.target.value as Q["type"] })}><option value="MCQ">MCQ</option><option value="MSQ">Multi-correct</option><option value="NAT">Numerical</option></select>
            <input className="!w-28 !py-1.5" list="sections" placeholder="Section" value={bulk.section} onChange={(e) => setBulk({ ...bulk, section: e.target.value })} />
            <button className="btn-primary !py-1.5" onClick={applyBulk}>Apply</button>
            <span className="text-slate-400">e.g. Q1–20 MCQ “Maths”, then Q21–25 Numerical “Maths”</span>
          </div>
        )}

        {!qs.length ? <p className="card text-sm text-slate-500">No questions yet. Crop them from a PDF or upload images above.</p> : (
          <ul className="space-y-3">
            {qs.map((q, i) => (
              <li key={q.key} className="card flex flex-wrap items-start gap-4 !py-3">
                <div className="w-10 shrink-0 text-center"><div className="text-lg font-extrabold text-brand-700">{i + 1}</div></div>
                <div className="flex h-28 w-56 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                  {q.preview ? <img src={q.preview} alt={`Question ${i + 1}`} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-red-500">no image</span>}
                </div>
                <div className="grid min-w-[16rem] flex-1 gap-3 sm:grid-cols-3">
                  <div><label>Type</label><select value={q.type} onChange={(e) => upd(q.key, { type: e.target.value as Q["type"], options: e.target.value === "NAT" ? "" : q.options || "1,2,3,4" })}><option value="MCQ">MCQ</option><option value="MSQ">Multi-correct</option><option value="NAT">Numerical</option></select></div>
                  <div><label>Section</label><input list="sections" value={q.section} onChange={(e) => upd(q.key, { section: e.target.value })} /></div>
                  <div><label>Options</label><input disabled={q.type === "NAT"} value={q.options} onChange={(e) => upd(q.key, { options: e.target.value })} placeholder={q.type === "NAT" ? "—" : "1,2,3,4"} /></div>
                </div>
                <div className="flex shrink-0 flex-col gap-1.5 text-xs">
                  <div className="flex gap-1.5"><button className="btn-ghost !px-2.5 !py-1" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button><button className="btn-ghost !px-2.5 !py-1" disabled={i === qs.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button><button className="btn-ghost !px-2.5 !py-1 !text-red-600" onClick={() => remove(i)} aria-label="Remove">✕</button></div>
                  <label className="btn-ghost cursor-pointer !px-2.5 !py-1 !normal-case !tracking-normal !text-xs !font-semibold !text-slate-600">Replace image<input type="file" accept="image/*" className="hidden" onChange={(e) => replaceImage(q.key, e.target.files?.[0])} /></label>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/95 px-1 py-4 backdrop-blur">
        <span className="text-sm text-slate-500">{progress ? `Uploading images… ${progress.done}/${progress.total}` : saved ? "All changes saved." : `${qs.length} question${qs.length === 1 ? "" : "s"} — not saved yet`}</span>
        <button className="btn-primary" disabled={!qs.length || !!progress} onClick={save}>{progress ? "Saving…" : "Save question paper"}</button>
      </div>
    </div>
  );
}

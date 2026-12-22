"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, downloadCsv, fmtDate, useApi } from "@/lib/client";
import { parseKey } from "@/lib/keyparse";
import { Empty, F, Loading, Notice, PageHead, ProgrammeSelect, Stat, Table, Th } from "@/components/admin/ui";

const toLocal = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function ExamKeyAndResults() {
  const { module } = useParams<{ module: string }>();
  const keyApi = useApi<any>(`/api/admin/exams/${module}/key`);
  const [prog, setProg] = useState("");
  const [find, setFind] = useState("");
  const progs = useApi<{ programmes: any[] }>("/api/admin/programmes").data?.programmes ?? [];
  const an = useApi<any>(`/api/admin/exams/${module}/analytics${prog ? `?programme_id=${prog}` : ""}`);

  const [text, setText] = useState("");
  const [marking, setMarking] = useState({ correct: 4, wrong: -1, unattempted: 0 });
  const [custom, setCustom] = useState(false);
  const [publish, setPublish] = useState(true);
  const [releaseAt, setReleaseAt] = useState("");
  const [close, setClose] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const key = keyApi.data?.key; const expected: number | null = keyApi.data?.questions ?? null;
  useEffect(() => {
    if (key) { setText((key.answers as string[]).join("\n")); setPublish(key.published); setReleaseAt(key.release_at ? toLocal(key.release_at) : ""); setCustom(key.marking === null); if (key.marking) setMarking({ unattempted: 0, ...key.marking }); }
  }, [key]);

  const parsed = useMemo(() => parseKey(text), [text]);
  const countOk = expected !== null && parsed.length === expected;

  async function submitKey() {
    setBusy(true); setMsg(null);
    const r = await api<{ message: string }>(`/api/admin/exams/${module}/key`, "POST", { text, marking: custom ? null : marking, published: publish, releaseAt: publish && releaseAt ? releaseAt : null, closeExam: close });
    setBusy(false);
    setMsg({ kind: r.success ? "ok" : "error", text: r.message ?? "Failed" });
    if (r.success) { keyApi.reload(); an.reload(); }
  }
  async function togglePublish(p: boolean) {
    const r = await api(`/api/admin/exams/${module}/key`, "PUT", { published: p, ...(p ? { releaseAt: releaseAt || null } : {}) });
    setMsg({ kind: r.success ? "ok" : "error", text: r.success ? (p ? "Results are now visible to students (exam closed)." : "Results hidden from students.") : r.message ?? "Failed" });
    keyApi.reload();
  }
  async function reprocess() {
    setBusy(true);
    const r = await api<{ processed: number }>(`/api/admin/exams/${module}/key`, "PUT", { reprocess: true });
    setBusy(false); setMsg({ kind: r.success ? "ok" : "error", text: r.success ? `Re-processed ${r.processed} results.` : r.message ?? "Failed" }); an.reload();
  }
  function onFile(f?: File) { if (f) f.text().then(setText); }

  if (keyApi.loading || !keyApi.data) return <Loading />;
  if (!keyApi.data.success) return <p className="card text-sm text-red-600">{keyApi.data.message}</p>;
  const a = an.data;
  const hard = a?.questions ? [...a.questions].sort((x: any, y: any) => x.accuracy - y.accuracy).slice(0, 8) : [];

  return (
    <>
      <PageHead title={a?.exam?.name ?? module} sub={`${module} · answer key and results`}><Link href={`/admin/exams/${module}/preview`} className="btn-ghost">Preview paper</Link><Link href={`/admin/exams/${module}/paper`} className="btn-ghost">Edit paper</Link><Link href="/admin/exams" className="btn-ghost">← All exams</Link></PageHead>
      {msg && <div className="mb-4"><Notice kind={msg.kind}>{msg.text}</Notice></div>}

      {/* ───── answer key ───── */}
      <section className="card mb-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Answer key</h2>
          {key?.published && key.release_at && new Date(key.release_at) > new Date() && <span className="chip bg-sky-100 text-sky-700">⏱ Results release {new Date(key.release_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
          {key && <span className="text-xs text-slate-500">Uploaded {fmtDate(key.uploaded_at)} by {key.uploaded_by} · {key.processed_count ?? 0} results processed</span>}
        </div>
        {expected === null && <div className="mb-4"><Notice kind="error">This exam has no question paper yet, so a key can&apos;t be validated. <Link href={`/admin/exams/${module}/paper`} className="font-bold underline">Add the paper →</Link></Notice></div>}
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <F label={`Key — ${expected ?? "?"} answers expected`} hint="One answer per line (or “1,B” lines, or a comma-separated list). Special answers: “3 OR -2”, “A;C” (multiple), “2.5 to 3”.">
              <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} className="font-mono" placeholder={"2\n3\n1\n…"} />
            </F>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <label className="btn-ghost cursor-pointer !normal-case !tracking-normal !text-sm !font-semibold !text-slate-700">Upload CSV / TXT<input type="file" accept=".csv,.txt,.json" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} /></label>
              <span className={countOk ? "font-semibold text-emerald-600" : "font-semibold text-amber-600"}>{parsed.length} answer{parsed.length === 1 ? "" : "s"} read{expected !== null && !countOk && ` — need ${expected}`}</span>
            </div>
          </div>
          <div className="space-y-4 lg:col-span-2">
            <div>
              <label>Marking scheme</label>
              <div className={`grid grid-cols-3 gap-2 ${custom ? "opacity-40" : ""}`}>
                {(["correct", "wrong", "unattempted"] as const).map((k) => (
                  <div key={k}><div className="mb-1 text-[11px] text-slate-500">{k === "unattempted" ? "Skipped" : k[0].toUpperCase() + k.slice(1)}</div><input type="number" step="0.25" disabled={custom} value={marking[k]} onChange={(e) => setMarking({ ...marking, [k]: Number(e.target.value) })} /></div>
                ))}
              </div>
              <label className="mt-2 flex items-center gap-2 !normal-case !tracking-normal !text-xs !font-medium !text-slate-600"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={custom} onChange={(e) => setCustom(e.target.checked)} /> Custom scheme (bonus marks etc.) — only count right/wrong, no marks</label>
            </div>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={close} onChange={(e) => setClose(e.target.checked)} /> Close the exam now</label>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish results to students</label>
            {publish && (
              <div className="rounded-xl bg-slate-50 p-3">
                <label htmlFor="rel">Release at (optional)</label>
                <input id="rel" type="datetime-local" value={releaseAt} onChange={(e) => setReleaseAt(e.target.value)} />
                <p className="mt-1.5 text-xs text-slate-500">{releaseAt ? "Every student will see their result at exactly this time — not before." : "Blank = results appear for everyone as soon as you save."}</p>
              </div>)}
            <button className="btn-primary w-full" disabled={busy || !countOk} onClick={submitKey}>{busy ? "Processing…" : key ? "Update key & re-process" : "Save key & process results"}</button>
            {key && (
              <div className="flex gap-2">
                <button className="btn-ghost flex-1" onClick={() => togglePublish(!key.published)}>{key.published ? "Hide from students" : "Publish to students"}</button>
                <button className="btn-ghost flex-1" onClick={reprocess} disabled={busy}>Re-process</button>
              </div>
            )}
            <p className="text-xs text-slate-500">Saving the key scores every submission and stores the result in the results table — nothing is read from files.</p>
          </div>
        </div>
      </section>

      {/* ───── analytics ───── */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Results &amp; analysis</h2>
        <div className="w-56"><ProgrammeSelect programmes={progs} value={prog} onChange={setProg} /></div>
      </div>
      {!a || an.loading ? <Loading /> : !a.success ? <p className="card text-sm text-red-600">{a.message}</p> : a.stats.students === 0 ? <Empty>No processed results yet. Upload the key above once students have submitted.</Empty> : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Students" value={a.stats.students} />
            <Stat label={a.stats.hasMarks ? "Average marks" : "Average correct"} value={a.stats.average} />
            <Stat label="Highest" value={a.stats.highest} tone="text-emerald-600" />
            <Stat label="Median" value={a.stats.median} tone="text-slate-700" />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="card">
              <h3 className="mb-3 font-bold">Section performance</h3>
              <div className="space-y-3">
                {a.sections.map((s: any) => (
                  <div key={s.name}>
                    <div className="mb-1 flex justify-between text-xs"><span className="font-semibold">{s.name}</span><span className="text-slate-500">{s.avgCorrectPct}% correct · {s.wrongPct}% wrong</span></div>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="bg-emerald-500" style={{ width: `${s.avgCorrectPct}%` }} /><div className="bg-red-400" style={{ width: `${s.wrongPct}%` }} /></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <h3 className="mb-3 font-bold">Hardest questions</h3>
              <ul className="space-y-1.5 text-sm">
                {hard.map((q: any) => (
                  <li key={q.n} className="flex items-center gap-3"><span className="w-10 font-semibold">Q{q.n}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand-500" style={{ width: `${q.accuracy}%` }} /></div><span className="w-24 text-right text-xs text-slate-500">{q.accuracy}% right</span></li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mb-3 mt-8 flex items-center justify-between">
            <h3 className="font-bold">Rank list</h3>
            <input className="!w-56 !py-2" placeholder="Find student…" value={find} onChange={(e) => setFind(e.target.value)} />
            <button className="btn-ghost !py-2" onClick={() => downloadCsv(`${module}-results.csv`, [["Rank", "Student ID", "Name", "Marks", "Max", "Correct", "Wrong", "Skipped", "Minutes", "Times left window", "Seconds away"], ...a.ranks.map((r: any) => [r.rank, r.s_id, r.name, r.marks, r.maxMarks, r.correct, r.wrong, r.skipped, r.minutes, r.tabSwitches, r.hiddenSec])])}>Download CSV</button>
          </div>
          <Table>
            <thead className="border-b border-slate-100"><tr><Th>Rank</Th><Th>Student</Th><Th>Marks</Th><Th>✓</Th><Th>✗</Th><Th>Skipped</Th><Th>Time</Th><Th>Left window</Th><Th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {a.ranks.filter((r: any) => !find || `${r.name} ${r.s_id}`.toLowerCase().includes(find.toLowerCase())).map((r: any) => (
                <tr key={r.s_id}><td className="px-4 py-2.5 font-bold text-brand-700">{r.rank}</td><td className="px-4 py-2.5"><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.s_id}</div></td>
                  <td className="px-4 py-2.5 font-semibold">{r.marks ?? "—"}{r.maxMarks ? <span className="text-xs font-normal text-slate-400"> / {r.maxMarks}</span> : null}</td>
                  <td className="px-4 py-2.5 text-emerald-600">{r.correct}</td><td className="px-4 py-2.5 text-red-500">{r.wrong}</td><td className="px-4 py-2.5 text-slate-500">{r.skipped}</td><td className="px-4 py-2.5 text-slate-500">{r.minutes} min</td><td className="px-4 py-2.5">{r.tabSwitches ? <span className={`chip ${r.tabSwitches >= 3 || r.hiddenSec >= 60 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`} title="Times the student left the exam window and total time away">⚠ {r.tabSwitches}× · {r.hiddenSec}s</span> : <span className="text-slate-300">—</span>}</td><td className="px-4 py-2.5 text-right"><Link href={`/admin/exams/${module}/review/${encodeURIComponent(r.s_id)}`} className="btn-ghost !px-3 !py-1.5">Review</Link></td></tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </>
  );
}

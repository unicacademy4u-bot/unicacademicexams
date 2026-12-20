"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApi } from "@/lib/client";
import { Loading, Notice, PageHead } from "@/components/admin/ui";

type Q = { q_no: number; type: "MCQ" | "MSQ" | "NAT"; section: string; options: string[]; image_id: number | null };
const TYPE = { MCQ: "Single correct", MSQ: "One or more correct", NAT: "Numerical answer" } as const;

/** The whole question paper in one scrollable, printable page — exactly the questions students get, in order. */
export default function PaperPreview() {
  const { module } = useParams<{ module: string }>();
  const paper = useApi<{ exam: { name: string; active: boolean }; legacy: boolean; questions: Q[] }>(`/api/admin/exams/${module}/paper`);
  const key = useApi<{ key: { answers: string[]; published: boolean } | null; questions: number | null }>(`/api/admin/exams/${module}/key`);
  const [showKey, setShowKey] = useState(false);
  const [broken, setBroken] = useState<Set<number>>(new Set());

  const qs = paper.data?.questions ?? [];
  const answers = key.data?.key?.answers ?? null;
  const sections = useMemo(() => { const m = new Map<string, Q[]>(); qs.forEach((q) => m.set(q.section, [...(m.get(q.section) ?? []), q])); return [...m.entries()]; }, [qs]);

  if (paper.loading || !paper.data) return <Loading />;
  if (!paper.data.success) return <p className="card text-sm text-red-600">{paper.data.message}</p>;
  if (!qs.length) return <><PageHead title="Question paper preview" sub={module}><Link href={`/admin/exams/${module}/paper`} className="btn-primary">Add the question paper</Link></PageHead><p className="card text-sm text-slate-500">This exam has no questions yet.</p></>;

  const keyMismatch = answers && answers.length !== qs.length;
  return (
    <>
      <PageHead title={paper.data.exam.name} sub={`${module} · full question paper preview · ${qs.length} questions`}>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button className="btn-primary" onClick={() => window.print()}>Print / Save PDF</button>
          <Link href={`/admin/exams/${module}/paper`} className="btn-ghost">Edit paper</Link>
          <Link href={`/admin/exams/${module}`} className="btn-ghost">Answer key &amp; results</Link>
          <Link href="/admin/exams" className="btn-ghost">← All exams</Link>
        </div>
      </PageHead>

      <div className="mb-5 space-y-3 print:hidden">
        {paper.data.legacy && <Notice kind="info">This paper is still stored as files in the repo (it opens fine, but can&apos;t be edited here until you run <code>npm run setup</code> to import it).</Notice>}
        {broken.size > 0 && <Notice kind="error">{broken.size} question{broken.size > 1 ? "s have" : " has"} no readable image: Q{[...broken].sort((a, b) => a - b).join(", Q")}. Students would see a blank question — fix these in the paper editor.</Notice>}
        {keyMismatch && <Notice kind="error">The saved answer key has {answers!.length} answers but the paper has {qs.length} questions — upload the key again.</Notice>}
        <div className="card flex flex-wrap items-center justify-between gap-4 !py-3">
          <div className="flex flex-wrap gap-2 text-sm">{sections.map(([name, list]) => <a key={name} href={`#sec-${encodeURIComponent(name)}`} className="chip bg-brand-50 !px-3 !py-1.5 text-brand-700 hover:bg-brand-100">{name} · {list.length}</a>)}</div>
          {answers && !keyMismatch
            ? <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-semibold !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Show answer key</label>
            : <span className="text-xs text-slate-400">{key.data?.key ? "" : "No answer key uploaded yet"}</span>}
        </div>
      </div>

      <div className="mb-6 hidden text-center print:block"><h1 className="text-xl font-bold">{paper.data.exam.name}</h1><p className="text-sm text-slate-500">UNIC Academy · {qs.length} questions</p><p className="mt-1 text-xs font-bold tracking-widest text-slate-400">CLARITY 🧠 CONFIDENCE 💪🏽 CONQUER 🏆</p></div>

      {sections.map(([name, list]) => (
        <section key={name} id={`sec-${encodeURIComponent(name)}`} className="mb-10 scroll-mt-6">
          <h2 className="mb-4 flex items-center gap-3 text-lg font-extrabold"><span className="rounded-lg bg-brand-900 px-3 py-1 text-sm text-gold-400">{name}</span><span className="text-sm font-medium text-slate-500">{list.length} questions · Q{list[0].q_no}–Q{list[list.length - 1].q_no}</span></h2>
          <ul className="space-y-4">
            {list.map((q) => {
              const ans = answers && !keyMismatch ? answers[q.q_no - 1] : null;
              return (
                <li key={q.q_no} className="card print:break-inside-avoid">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-brand-700">Q{q.q_no}</span>
                    <span className="chip bg-slate-100 text-slate-600">{TYPE[q.type]}</span>
                    {q.type !== "NAT" && <span className="text-xs text-slate-400">options {q.options.join(" · ")}</span>}
                    {showKey && ans && <span className="chip ml-auto bg-emerald-100 text-emerald-700">Answer: {ans}</span>}
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" src={`/api/exams/${module}/image/${q.q_no}`} alt={`Question ${q.q_no}`} onError={() => setBroken((s) => new Set(s).add(q.q_no))}
                    className="mt-3 max-h-[34rem] w-auto max-w-full rounded-lg border border-slate-100 bg-white" />
                  {q.type !== "NAT" && (
                    <div className="mt-3 flex items-center gap-2">{q.options.map((o) => {
                      const right = showKey && !!ans && ans.split(/;|\bOR\b/).map((x) => x.trim()).includes(o);
                      return <span key={o} className={`grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-bold ring-2 ${right ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-slate-500 ring-slate-200"}`}>{o}</span>;
                    })}</div>)}
                  {q.type === "NAT" && <p className="mt-3 text-sm italic text-slate-400">Students type a numerical answer.</p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

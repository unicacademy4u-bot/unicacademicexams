"use client";
import Link from "next/link";
import type { PublicExam } from "@/lib/exams";

export default function ExamsPanel({ exams, onViewResults }: { exams: PublicExam[]; onViewResults: () => void }) {
  const open = exams.filter((e) => e.active);
  const closed = exams.filter((e) => !e.active);

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-4 text-lg font-bold">Open now</h2>
        {open.length === 0 && <p className="card text-sm text-slate-500">No exams are open right now. Check back soon.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {open.map((e) => (
            <article key={e.module} className="card flex flex-col">
              <span className="chip mb-3 w-fit bg-emerald-100 text-emerald-700">● Live</span>
              <h3 className="font-bold leading-snug">{e.name}</h3>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-500">
                <div><dt>Duration</dt><dd className="text-sm font-semibold text-ink">{e.durationMin} min</dd></div>
                <div><dt>Questions</dt><dd className="text-sm font-semibold text-ink">{e.totalQuestions}</dd></div>
                <div><dt>Scheduled</dt><dd className="text-sm font-semibold text-ink">{e.startTime?.split(" ")[0] ?? "—"}</dd></div>
              </dl>
              <Link href={`/exam/${e.module}`} className="btn-primary mt-5">Start exam →</Link>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Past exams</h2>
          <button onClick={onViewResults} className="text-sm font-semibold text-brand-600 hover:underline">View my results →</button>
        </div>
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-100">
          {closed.map((e) => (
            <li key={e.module} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
              <span className="font-medium">{e.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{e.startTime?.split(" ")[0]} · {e.durationMin} min</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

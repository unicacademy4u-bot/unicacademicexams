"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api, fmtDate } from "@/lib/client";
import { fmtSec, GRADE_SCALE } from "@/lib/grade";
import type { Review } from "@/lib/review";

type Q = Review extends infer R ? (R extends { questions: (infer X)[] } ? X : never) : never;
const STATUS = {
  correct: { label: "Correct", chip: "bg-emerald-100 text-emerald-700", bar: "border-l-emerald-500" },
  wrong: { label: "Wrong", chip: "bg-red-100 text-red-700", bar: "border-l-red-500" },
  skipped: { label: "Not answered", chip: "bg-amber-100 text-amber-700", bar: "border-l-amber-400" },
  unseen: { label: "Not visited", chip: "bg-slate-100 text-slate-600", bar: "border-l-slate-300" },
} as const;
const DIFF: Record<string, string> = { Easy: "bg-emerald-50 text-emerald-700", Medium: "bg-sky-50 text-sky-700", Hard: "bg-orange-50 text-orange-700", "Very hard": "bg-red-50 text-red-700" };
const GRADE_TONE: Record<string, string> = { "A+": "bg-emerald-500", A: "bg-sky-500", B: "bg-amber-500", C: "bg-pink-500", D: "bg-red-500" };
const sign = (n: number | null) => (n === null ? "" : n > 0 ? `+${n}` : String(n));

export default function ResultReview({ module, endpoint, backHref, staff }: { module: string; endpoint: string; backHref: string; staff?: boolean }) {
  const [r, setR] = useState<Review | null>(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState<"all" | Q["status"]>("all");
  const [section, setSection] = useState("");
  const [sort, setSort] = useState<"order" | "time">("order");
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [allImages, setAllImages] = useState(true);   // questions are shown with their answers by default
  const [view, setView] = useState<"cards" | "table">("cards");

  useEffect(() => { api<{ review: Review }>(endpoint).then((d) => (d.success ? setR(d.review) : setErr(d.message ?? "Could not load"))); }, [endpoint]);

  const list = useMemo(() => {
    if (!r) return [];
    const x = (r.questions as Q[]).filter((q) => (filter === "all" || q.status === filter) && (!section || q.section === section));
    return sort === "time" ? [...x].sort((a, b) => (b.sec ?? -1) - (a.sec ?? -1)) : x;
  }, [r, filter, section, sort]);

  if (err) return <div className="card mx-auto max-w-lg text-center"><p className="text-sm text-red-600">{err}</p><Link href={backHref} className="btn-primary mt-4">← Back</Link></div>;
  if (!r) return <p className="text-sm text-slate-500">Loading your review…</p>;

  const s = r.summary, qs = r.questions as Q[];
  const count = (st: Q["status"]) => qs.filter((q) => q.status === st).length;
  const hasMarks = s.marks !== null;
  const jump = (n: number) => { setFilter("all"); setSection(""); setOpen((o) => ({ ...o, [n]: true })); setTimeout(() => document.getElementById(`q-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60); };
  const scoreBar = (v: number | null, max: number) => `${Math.max(0, Math.min(100, ((v ?? 0) / Math.max(1, max)) * 100))}%`;
  const barMax = hasMarks ? (s.maxMarks ?? 1) : s.total;
  const mine = hasMarks ? s.marks : s.correct;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* header */}
      <section className="card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            {staff && <span className="chip mb-2 bg-brand-50 text-brand-700 print:hidden">Staff view</span>}
            <h1 className="text-xl font-extrabold">{r.exam.name}</h1>
            <p className="mt-1 text-sm text-slate-500">{r.exam.module} · {r.exam.durationMin} min · {r.exam.totalQuestions} questions · submitted {fmtDate(r.exam.submittedAt, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
            <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
              {[["Name", r.student.name], ["Student ID", r.student.stdId], ["Email", r.student.email || "—"], ["Class", r.student.className || "—"]].map(([k, v]) => <div key={k}><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</dt><dd className="break-all font-semibold">{v}</dd></div>)}
            </dl>
          </div>
          <div className="flex gap-2 print:hidden">
            <button className="btn-primary" onClick={() => window.print()}>Print / Save PDF</button>
            <Link href={backHref} className="btn-ghost">← Back</Link>
          </div>
        </div>
      </section>

      {/* score */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card flex items-center gap-5 lg:col-span-1">
          <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-3xl font-black text-white ${GRADE_TONE[s.grade]}`}>{s.grade}</div>
          <div>
            <div className="text-3xl font-extrabold text-brand-700">{hasMarks ? s.marks : s.correct}<span className="text-base font-semibold text-slate-400">{hasMarks ? ` / ${s.maxMarks}` : ` / ${s.total} correct`}</span></div>
            <div className="text-sm font-semibold">{s.percentage}% · {s.gradeText}</div>
            <div className="text-xs text-slate-500">{s.rank ? `Rank ${s.rank} of ${s.participants}` : ""}{s.betterThan !== null && ` · better than ${s.betterThan}% of the class`}</div>
          </div>
        </div>
        <div className="card lg:col-span-2">
          <p className="text-sm font-semibold">{s.remark}</p>
          <div className="mt-4 space-y-2.5 text-xs">
            {[["You", mine, "bg-brand-500"], ["Class average", s.average, "bg-slate-400"], ["Highest", s.highest, "bg-emerald-500"]].map(([label, v, tone]) => (
              <div key={label as string} className="flex items-center gap-3"><span className="w-24 shrink-0 text-slate-500">{label as string}</span><div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${tone}`} style={{ width: scoreBar(v as number | null, barMax) }} /></div><span className="w-12 text-right font-bold">{v === null ? "—" : Math.round((v as number) * 10) / 10}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          ["Attempted", s.attempted, `of ${s.total}`, "text-ink"], ["Correct", s.correct, "", "text-emerald-600"], ["Wrong", s.wrong, "", "text-red-600"],
          ["Not answered", s.notAnswered, "opened, left blank", "text-amber-600"], ["Not visited", s.notVisited, "never opened", "text-slate-500"],
          ...(hasMarks ? [["Positive marks", sign(s.positive), "", "text-emerald-600"], ["Negative marks", s.negative ? `−${s.negative}` : "0", "", "text-red-600"], ["Final marks", s.marks, `of ${s.maxMarks}`, "text-brand-700"]] : []),
          ["Accuracy", `${s.accuracy}%`, "correct ÷ attempted", "text-ink"], ["Attempt rate", `${s.attemptPct}%`, "attempted ÷ total", "text-ink"],
          ["Time on questions", fmtSec(s.timeSec), r.hasTimes ? "" : "re-process to see", "text-ink"], ["Avg per question", fmtSec(s.avgSecPerQuestion), "", "text-ink"],
        ] as [string, string | number | null, string, string][]).map(([k, v, sub, tone]) => (
          <div key={k} className="card !p-4"><div className={`text-2xl font-extrabold ${tone}`}>{v ?? "—"}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</div>{sub && <div className="text-[11px] text-slate-400">{sub}</div>}</div>
        ))}
      </section>

      {/* sections */}
      <section className="card !p-0 overflow-x-auto">
        <h2 className="px-5 pt-5 font-bold">Section-wise performance</h2>
        <table className="mt-3 w-full text-sm">
          <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500"><tr>{["Section", "Questions", "Correct", "Wrong", "Skipped", hasMarks ? "Marks" : "", "Accuracy", "Attempted", "Time"].filter(Boolean).map((h) => <th key={h} className="px-4 py-2.5 text-left font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {r.sections.map((x) => (
              <tr key={x.name} className={r.sections.length < 2 ? "" : r.insights.weakest === x.name ? "bg-red-50/40" : r.insights.strongest === x.name ? "bg-emerald-50/40" : ""}>
                <td className="px-4 py-2.5 font-semibold">{x.name}{r.sections.length > 1 && r.insights.strongest === x.name && <span className="chip ml-2 bg-emerald-100 text-emerald-700">Strongest</span>}{r.sections.length > 1 && r.insights.weakest === x.name && <span className="chip ml-2 bg-red-100 text-red-700">Needs work</span>}</td>
                <td className="px-4 py-2.5">{x.total}</td><td className="px-4 py-2.5 text-emerald-600">{x.correct}</td><td className="px-4 py-2.5 text-red-500">{x.wrong}</td><td className="px-4 py-2.5 text-slate-500">{x.skipped}</td>
                {hasMarks && <td className="px-4 py-2.5 font-semibold">{x.marks}<span className="font-normal text-slate-400"> / {x.maxMarks}</span></td>}
                <td className="px-4 py-2.5">{x.accuracy}%</td><td className="px-4 py-2.5">{x.attemptPct}%</td><td className="px-4 py-2.5 text-slate-500">{fmtSec(x.sec)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* insights */}
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="card">
          <h3 className="font-bold">Look at these first</h3>
          <p className="mt-1 text-xs text-slate-500">Easy questions (most of the class got them) that you missed.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{r.insights.easyMissed.length ? r.insights.easyMissed.map((n) => <button key={n} onClick={() => jump(n)} className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-100">Q{n}</button>) : <span className="text-sm text-emerald-600">None — well done!</span>}</div>
        </div>
        <div className="card">
          <h3 className="font-bold">Hard ones you cracked</h3>
          <p className="mt-1 text-xs text-slate-500">Questions most of the class got wrong.</p>
          <div className="mt-3 flex flex-wrap gap-1.5">{r.insights.hardRight.length ? r.insights.hardRight.map((n) => <button key={n} onClick={() => jump(n)} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 hover:bg-emerald-100">Q{n}</button>) : <span className="text-sm text-slate-400">—</span>}</div>
        </div>
        <div className="card">
          <h3 className="font-bold">Where your time went</h3>
          <p className="mt-1 text-xs text-slate-500">Your five slowest questions.</p>
          <ul className="mt-3 space-y-1.5 text-sm">{r.insights.slowest.length ? r.insights.slowest.map((x) => <li key={x.n} className="flex items-center justify-between"><button className="font-bold text-brand-600 hover:underline" onClick={() => jump(x.n)}>Q{x.n}</button><span className="text-slate-500">{fmtSec(x.sec)}{x.classAvgSec !== null && ` · class ${fmtSec(x.classAvgSec)}`}</span><span className={`chip ${STATUS[x.status as Q["status"]].chip}`}>{STATUS[x.status as Q["status"]].label}</span></li>) : <li className="text-slate-400">No time data</li>}</ul>
        </div>
      </section>

      {/* question-wise: every question with its picture, your answer, the key and the result */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <h2 className="text-lg font-bold">Question-wise review</h2>
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              {([["cards", "With questions"], ["table", "Answer table"]] as const).map(([k, l]) => <button key={k} onClick={() => setView(k)} className={`rounded-lg px-3.5 py-1.5 transition ${view === k ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>{l}</button>)}
            </div>
            {view === "cards" && <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={allImages} onChange={(e) => setAllImages(e.target.checked)} /> Show question images</label>}
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
          {([["all", `All ${qs.length}`], ["correct", `Correct ${count("correct")}`], ["wrong", `Wrong ${count("wrong")}`], ["skipped", `Not answered ${count("skipped")}`], ["unseen", `Not visited ${count("unseen")}`]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`chip !px-3.5 !py-1.5 transition ${filter === k ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{l}</button>
          ))}
          <select className="!w-auto !py-1.5 !text-xs" value={section} onChange={(e) => setSection(e.target.value)}><option value="">All sections</option>{r.sections.map((x) => <option key={x.name}>{x.name}</option>)}</select>
          <select className="!w-auto !py-1.5 !text-xs" value={sort} onChange={(e) => setSort(e.target.value as "order" | "time")}><option value="order">Question order</option><option value="time">Most time first</option></select>
        </div>

        {qs.some((x) => x.pos && x.pos !== x.n) && <p className="mb-4 rounded-xl bg-sky-50 px-4 py-2.5 text-sm text-sky-800 print:hidden">ℹ️ Questions are numbered here exactly as in the <b>original question paper</b>, the same for every student. During the exam your screen showed them in a different order{qs.some((x) => x.pos) ? " (each question notes “you saw it as #…”)" : ""}.</p>}
        {view === "table" ? (
          <div className="card !p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500"><tr>{["Question", "Section", qs.some((x) => x.pos && x.pos !== x.n) ? "Seen as" : "", "Your response", "Correct answer", "Result", hasMarks ? "Marks" : "", "Time"].filter(Boolean).map((h) => <th key={h} className="px-4 py-2.5 text-left font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((q) => (
                  <tr key={q.n} id={`q-${q.n}`} className={q.status === "correct" ? "bg-emerald-50/50" : q.status === "wrong" ? "bg-red-50/50" : ""}>
                    <td className="px-4 py-2 font-extrabold text-brand-700">Q{q.n}</td><td className="px-4 py-2 text-xs text-slate-500">{q.section}</td>{qs.some((x) => x.pos && x.pos !== x.n) && <td className="px-4 py-2 text-xs text-slate-400">{q.pos ? `#${q.pos}` : "—"}</td>}
                    <td className={`px-4 py-2 font-bold ${q.status === "correct" ? "text-emerald-600" : q.status === "wrong" ? "text-red-600" : "text-slate-400"}`}>{q.given || (q.status === "unseen" ? "Not visited" : "Not answered")}</td>
                    <td className="px-4 py-2 font-bold">{q.key ?? "—"}</td>
                    <td className="px-4 py-2"><span className={`chip ${STATUS[q.status].chip}`}>{q.status === "correct" ? "✓ Correct" : q.status === "wrong" ? "✗ Wrong" : STATUS[q.status].label}</span></td>
                    {hasMarks && <td className={`px-4 py-2 font-bold ${q.marks === null ? "" : q.marks > 0 ? "text-emerald-600" : q.marks < 0 ? "text-red-600" : "text-slate-400"}`}>{sign(q.marks)}</td>}
                    <td className="px-4 py-2 text-slate-500">{fmtSec(q.sec)}</td>
                  </tr>
                ))}
                {!list.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate-500">No questions match this filter.</td></tr>}
              </tbody>
            </table>
          </div>
        ) : (
          <ul className="space-y-4">
            {list.map((q) => {
              const st = STATUS[q.status]; const show = allImages || open[q.n];
              const mine = (q.given || "").split(";").filter(Boolean), keys = (q.key || "").split(/;|\bOR\b/).map((x) => x.trim());
              return (
                <li key={q.n} id={`q-${q.n}`} className={`card border-l-4 !py-4 print:break-inside-avoid ${st.bar}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-extrabold text-brand-700">Q{q.n}</span>
                    {q.pos && q.pos !== q.n && <span className="text-xs text-slate-400" title="The position this question had on your own exam screen">you saw it as #{q.pos}</span>}
                    <span className={`chip ${st.chip}`}>{q.status === "correct" ? "✓ Correct" : q.status === "wrong" ? "✗ Wrong" : st.label}</span>
                    <span className="chip bg-slate-100 text-slate-600">{q.section}</span>
                    <span className="chip bg-slate-100 text-slate-500">{q.type === "NAT" ? "Numerical" : q.type === "MSQ" ? "Multi-correct" : "MCQ"}</span>
                    {q.difficulty && <span className={`chip ${DIFF[q.difficulty]}`}>{q.difficulty}</span>}
                    {q.marks !== null && <span className={`ml-auto text-sm font-extrabold ${q.marks > 0 ? "text-emerald-600" : q.marks < 0 ? "text-red-600" : "text-slate-400"}`}>{sign(q.marks)} marks</span>}
                  </div>

                  {q.hasImage && (show
                    ? <img loading="eager" src={`/api/exams/${module}/image/${q.n}`} alt={`Question ${q.n}`} className="mt-3 max-h-[32rem] w-auto max-w-full rounded-lg border border-slate-100 bg-white" />
                    : <button className="mt-3 text-xs font-semibold text-brand-600 hover:underline print:hidden" onClick={() => setOpen({ ...open, [q.n]: true })}>Show question</button>)}

                  {/* the answer, laid out against the options */}
                  <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-slate-50 px-4 py-3">
                    {q.type !== "NAT" && q.options.length > 0 && (
                      <div className="flex items-center gap-2" aria-label="Options">
                        {q.options.map((o) => {
                          const picked = mine.includes(o), right = keys.includes(o);
                          const tone = picked && right ? "bg-emerald-500 text-white ring-emerald-500" : picked ? "bg-red-500 text-white ring-red-500" : right ? "bg-white text-emerald-700 ring-emerald-500" : "bg-white text-slate-500 ring-slate-200";
                          return <span key={o} title={picked ? "Your answer" : right ? "Correct answer" : ""} className={`grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-bold ring-2 ${tone}`}>{o}{picked && right ? " ✓" : picked ? " ✗" : ""}</span>;
                        })}
                      </div>
                    )}
                    <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                      <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Your answer</dt><dd className={`text-base font-bold ${q.status === "correct" ? "text-emerald-600" : q.status === "wrong" ? "text-red-600" : "text-slate-400"}`}>{q.given || (q.status === "unseen" ? "Not visited" : "Not answered")}</dd></div>
                      <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Correct answer</dt><dd className="text-base font-bold text-emerald-700">{q.key ?? "—"}</dd></div>
                      <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Your time</dt><dd className="font-semibold">{fmtSec(q.sec)}{q.classAvgSec !== null && <span className="font-normal text-slate-400"> · class {fmtSec(q.classAvgSec)}</span>}</dd></div>
                      <div><dt className="text-[11px] font-semibold uppercase text-slate-400">Class got it right</dt><dd className="font-semibold">{q.classCorrectPct === null ? "—" : `${q.classCorrectPct}%`}</dd></div>
                    </dl>
                  </div>
                </li>
              );
            })}
            {!list.length && <li className="card text-center text-sm text-slate-500">No questions match this filter.</li>}
          </ul>
        )}
      </section>

      <p className="pb-6 text-center text-xs text-slate-400">Grade scale: {GRADE_SCALE}. Difficulty = share of the class that did not answer correctly (Easy &lt; 30%, Medium 30–49%, Hard 50–74%, Very hard 75%+). {r.marking ? `Marking: +${r.marking.correct} correct, ${r.marking.wrong} wrong, ${r.marking.unattempted ?? 0} unanswered.` : "This exam uses a custom marking scheme, so only counts are shown."}</p>
    </div>
  );
}

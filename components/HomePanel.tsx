"use client";
import type { Tab } from "./Dashboard";

type FeedItem = { id: string; type: "class" | "exam" | "task" | "announcement" | "result"; title: string; text: string; urgent: boolean; tone: "info" | "warn" | "good" | "bad"; tab: string; unread: boolean };
type TodayClass = { id: number; subject: string; topic: string | null; faculty: string; start: string; end: string; state: "next" | "live" | "done" | "cancelled"; links: { video?: string | null; notes?: string | null; assignment?: string | null } };
export type HomeData = {
  success: boolean; today: TodayClass[]; feed: FeedItem[]; unread: number;
  stats: { attendancePct: number | null; classesMarked: number; tasksPending: number; upcomingExams: number; lastResult: { name: string; marks: number | null; maxMarks: number | null; rank: number | null; module: string } | null };
};

const ICON = { class: "📅", exam: "📝", task: "📚", announcement: "📢", result: "🏅" } as const;
const TONE = { info: "border-l-sky-400", warn: "border-l-amber-400", good: "border-l-emerald-500", bad: "border-l-red-500" } as const;
const STATE = { next: ["Up next", "bg-sky-100 text-sky-700"], live: ["Happening now", "bg-emerald-100 text-emerald-700"], done: ["Finished", "bg-slate-100 text-slate-500"], cancelled: ["Cancelled / postponed", "bg-red-100 text-red-700"] } as const;

function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }

export default function HomePanel({ firstName, user, data, error, onGo, onRefresh }: {
  firstName: string; user: { stdId: string; className: string; programme: string; batch: string }; data: HomeData | null; error: string; onGo: (t: Tab) => void; onRefresh: () => void;
}) {
  if (error) return <div className="card text-sm text-red-600">{error} <button className="ml-2 font-semibold underline" onClick={onRefresh}>Try again</button></div>;
  if (!data) return <p className="text-sm text-slate-500">Loading your day…</p>;
  const s = data.stats;
  const pinned = data.feed.filter((f) => f.type === "announcement" && f.urgent);
  const rest = data.feed.filter((f) => !pinned.includes(f));
  const att = s.attendancePct;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold">{greeting()}, {firstName} 👋</h1>
        <p className="mt-1 text-sm text-slate-500">{[user.batch || user.programme, user.className, user.stdId].filter(Boolean).join(" · ")}</p>
      </div>

      {pinned.map((p) => (
        <div key={p.id} className="rounded-2xl border border-gold-400/50 bg-gold-400/10 p-4"><div className="text-sm font-bold">📌 {p.title}</div><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{p.text}</p></div>
      ))}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button onClick={() => onGo("attendance")} className="card !p-4 text-left transition hover:shadow-lg"><div className={`text-3xl font-extrabold ${att === null ? "text-slate-400" : att >= 75 ? "text-emerald-600" : "text-red-600"}`}>{att === null ? "—" : `${att}%`}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Attendance</div><div className="text-[11px] text-slate-400">{att === null ? "no classes marked yet" : att >= 75 ? `${s.classesMarked} classes · on track` : "below 75% — please attend more"}</div></button>
        <button onClick={() => onGo("tasks")} className="card !p-4 text-left transition hover:shadow-lg"><div className={`text-3xl font-extrabold ${s.tasksPending ? "text-amber-600" : "text-emerald-600"}`}>{s.tasksPending}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Homework to do</div><div className="text-[11px] text-slate-400">{s.tasksPending ? "tap to open" : "all caught up 🎉"}</div></button>
        <button onClick={() => onGo("exams")} className="card !p-4 text-left transition hover:shadow-lg"><div className={`text-3xl font-extrabold ${s.upcomingExams ? "text-brand-700" : "text-slate-400"}`}>{s.upcomingExams}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Exams coming</div><div className="text-[11px] text-slate-400">{s.upcomingExams ? "open or scheduled" : "nothing scheduled"}</div></button>
        <button onClick={() => onGo("results")} className="card !p-4 text-left transition hover:shadow-lg"><div className="text-3xl font-extrabold text-brand-700">{s.lastResult ? (s.lastResult.marks ?? "✓") : "—"}{s.lastResult?.maxMarks ? <span className="text-sm font-semibold text-slate-400"> /{s.lastResult.maxMarks}</span> : null}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Last result</div><div className="truncate text-[11px] text-slate-400">{s.lastResult ? `${s.lastResult.name}${s.lastResult.rank ? " · rank " + s.lastResult.rank : ""}` : "none published yet"}</div></button>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="lg:col-span-2">
          <h2 className="mb-3 text-lg font-bold">Today&apos;s classes</h2>
          {!data.today.length ? <p className="card text-sm text-slate-500">No classes scheduled today. Enjoy the free time — or revise! 📖</p> : (
            <ul className="space-y-3">
              {data.today.map((c) => (
                <li key={c.id} className="card !py-4">
                  <div className="flex items-start justify-between gap-2"><div><div className="font-bold">{c.subject}{c.topic && <span className="font-normal text-slate-500"> — {c.topic}</span>}</div><div className="mt-0.5 text-sm text-slate-500">{c.start}{c.end && ` – ${c.end}`} · {c.faculty}</div></div><span className={`chip shrink-0 ${STATE[c.state][1]}`}>{STATE[c.state][0]}</span></div>
                  {(c.links.notes || c.links.video || c.links.assignment) && <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold text-brand-600">{c.links.notes && <a href={c.links.notes} target="_blank" rel="noreferrer" className="hover:underline">Notes ↗</a>}{c.links.video && <a href={c.links.video} target="_blank" rel="noreferrer" className="hover:underline">Recording ↗</a>}{c.links.assignment && <a href={c.links.assignment} target="_blank" rel="noreferrer" className="hover:underline">Assignment ↗</a>}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold">What&apos;s new for you</h2>{data.unread > 0 && <span className="chip bg-gold-400 text-brand-900">{data.unread} new</span>}</div>
          {!rest.length ? <p className="card text-sm text-slate-500">You&apos;re all caught up. New classes, exams, homework and announcements will appear here.</p> : (
            <ul className="space-y-2.5">
              {rest.map((f) => (
                <li key={f.id}>
                  <button onClick={() => onGo(f.tab as Tab)} className={`card flex w-full items-start gap-3 border-l-4 !py-3 text-left transition hover:shadow-lg ${TONE[f.tone]}`}>
                    <span className="mt-0.5 text-xl" aria-hidden>{ICON[f.type]}</span>
                    <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-bold">{f.title}</span>{f.unread && <span className="chip shrink-0 bg-gold-400 !px-2 !py-0 text-[10px] text-brand-900">NEW</span>}</span><span className="mt-0.5 block text-sm text-slate-600">{f.text}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

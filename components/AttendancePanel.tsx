"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Rec = { id: number; classId: number; date: string; subject: string | null; topic: string | null; faculty: string | null; start: string | null; end: string | null; status: string | null; reason: string; assignmentSubmitted: boolean; links: Record<string, string | null> };
const TONE: Record<string, string> = { Present: "bg-emerald-100 text-emerald-700", Absent: "bg-red-100 text-red-700", Reason: "bg-amber-100 text-amber-700", Late: "bg-amber-100 text-amber-700" };

function Rate({ classId }: { classId: number }) {
  const [v, setV] = useState(0); const [done, setDone] = useState(false);
  async function pick(n: number) { setV(n); const r = await api("/api/feedback", "POST", { class_id: classId, rating: n }); setDone(r.success); }
  return (
    <span className="inline-flex items-center gap-0.5" title="Rate this class">
      {[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => pick(n)} aria-label={`${n} star`} className={`text-base leading-none ${n <= v ? "text-gold-500" : "text-slate-300 hover:text-gold-400"}`}>★</button>)}
      {done && <span className="ml-1 text-[11px] text-emerald-600">Thanks!</span>}
    </span>
  );
}

export default function AttendancePanel() {
  const [recs, setRecs] = useState<Rec[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/attendance").then((r) => r.json()).then((d) => (d.success ? setRecs(d.records) : setErr(d.message))).catch(() => setErr("Network error"));
  }, []);

  if (err) return <p className="card text-sm text-red-600">{err}</p>;
  if (!recs) return <p className="text-sm text-slate-500">Loading attendance…</p>;
  if (!recs.length) return <p className="card text-sm text-slate-500">No attendance has been marked for you yet.</p>;

  const present = recs.filter((r) => r.status === "Present").length;
  const pct = Math.round((present / recs.length) * 100);

  return (
    <div className="space-y-6">
      <div className="card flex items-center gap-6">
        <div className={`grid h-20 w-20 place-items-center rounded-full text-xl font-extrabold ${pct >= 75 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{pct}%</div>
        <div className="text-sm text-slate-600">
          <div className="text-base font-bold text-ink">Overall attendance</div>
          {present} present out of {recs.length} classes
        </div>
      </div>

      <ul className="space-y-3">
        {recs.map((r) => (
          <li key={r.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
            <div>
              <div className="font-semibold">{r.subject ?? "Class"}{r.topic && <span className="font-normal text-slate-500"> — {r.topic}</span>}</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {new Date(r.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                {r.start && ` · ${r.start.slice(0, 5)}${r.end ? `–${r.end.slice(0, 5)}` : ""}`}
                {r.faculty && ` · ${r.faculty}`}
              </div>
              {r.reason && <div className="mt-1 text-xs text-slate-500">Reason: {r.reason}</div>}
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold text-brand-600">
                {Object.entries(r.links).filter(([, v]) => v).map(([k, v]) => <a key={k} href={v!} target="_blank" rel="noreferrer" className="capitalize hover:underline">{k} ↗</a>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Rate classId={r.classId} />
              {r.assignmentSubmitted && <span className="chip bg-brand-50 text-brand-700">Assignment ✓</span>}
              <span className={`chip ${TONE[r.status ?? ""] ?? "bg-slate-100 text-slate-600"}`}>{r.status ?? "—"}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

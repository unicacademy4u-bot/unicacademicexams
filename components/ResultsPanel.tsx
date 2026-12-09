"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fmtDate } from "@/lib/client";
import { fmtSec } from "@/lib/grade";

type Result = {
  module: string; name: string; submittedAt: string; ready: boolean; correct?: number; wrong?: number; skipped?: number;
  marks?: number | null; maxMarks?: number | null; rank?: number | null; totalTimeSec?: number; releaseAt?: string | null;
};

export default function ResultsPanel() {
  const [list, setList] = useState<Result[] | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/results").then((r) => r.json()).then((d) => (d.success ? setList(d.results) : setErr(d.message))).catch(() => setErr("Network error"));
  }, []);

  if (err) return <p className="card text-sm text-red-600">{err}</p>;
  if (!list) return <p className="text-sm text-slate-500">Loading results…</p>;
  if (!list.length) return <p className="card text-sm text-slate-500">You haven&apos;t submitted any exams yet.</p>;

  return (
    <ul className="space-y-4">
      {list.map((r) => (
        <li key={r.module} className="card flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-bold">{r.name}</div>
            <div className="mt-1 text-xs text-slate-500">Submitted {fmtDate(r.submittedAt)}{r.ready && r.totalTimeSec ? ` · ${fmtSec(r.totalTimeSec)} on questions` : ""}</div>
            {!r.ready && <p className="mt-2 text-sm text-slate-500">Your answers are saved. {r.releaseAt && new Date(r.releaseAt) > new Date() ? <>Results for <b>every student</b> will be released on <b>{new Date(r.releaseAt).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b>.</> : "Results appear here once the exam has closed and the academy publishes them — for all students at the same time."}</p>}
          </div>
          {r.ready ? (
            <div className="flex items-center gap-5">
              <div className="text-right">
                {r.marks != null ? <div className="text-2xl font-extrabold text-brand-700">{r.marks}<span className="text-sm font-semibold text-slate-400"> / {r.maxMarks}</span></div>
                  : <div className="text-xl font-extrabold text-brand-700">{r.correct} correct</div>}
                <div className="text-[11px] text-slate-500">{r.rank ? `Rank ${r.rank} · ` : ""}{r.correct} ✓ · {r.wrong} ✗ · {r.skipped} skipped</div>
              </div>
              <Link href={`/results/${r.module}`} className="btn-primary">Question-wise review →</Link>
            </div>
          ) : <span className="chip bg-amber-100 text-amber-700">Result pending</span>}
        </li>
      ))}
    </ul>
  );
}

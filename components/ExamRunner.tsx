"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Logo from "./Logo";
import type { PublicExam } from "@/lib/exams";

type Q = { n: number; type: "MCQ" | "MSQ" | "NAT"; section: string; options: string[]; image: string | null };
type Saved = { answers: Record<string, string>; visited: Record<number, boolean>; review: Record<number, boolean>; timeSpent: Record<number, number>; current: number };

const fmt = (s: number) => `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ":" : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function ExamRunner({ exam, candidate, storageKey, alreadySubmitted, resuming }: {
  exam: PublicExam; candidate: { name: string; stdId: string }; storageKey: string; alreadySubmitted: boolean; resuming: boolean;
}) {
  const [phase, setPhase] = useState<"intro" | "running" | "done">(alreadySubmitted ? "done" : "intro");
  const [questions, setQuestions] = useState<Q[]>([]);
  const [state, setState] = useState<Saved>({ answers: {}, visited: {}, review: {}, timeSpent: {}, current: 0 });
  const [secondsLeft, setSecondsLeft] = useState(exam.durationMin * 60);
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const endsAt = useRef(0);
  const clockSkew = useRef(0);
  const questionShownAt = useRef(0);
  const submitted = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const qRef = useRef<Q[]>([]);
  qRef.current = questions;
  // how often / how long the student left the exam window (reported to staff only)
  const integ = useRef({ tabSwitches: 0, hiddenSec: 0 });
  const awayAt = useRef<number | null>(null);
  const [awayCount, setAwayCount] = useState(0);

  /* ── start / resume ───────────────────────────── */
  async function start() {
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/exams/${exam.module}/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
      const d = await res.json();
      if (!d.success) { if (res.status === 409) setPhase("done"); else setError(d.message); return; }
      clockSkew.current = d.serverNow - Date.now();
      endsAt.current = d.endsAt;
      setQuestions(d.questions);
      let saved: Saved | null = null;
      try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "null"); } catch {}
      const init = saved ?? { answers: {}, visited: {}, review: {}, timeSpent: {}, current: 0 };
      init.visited[init.current] = true;
      try { const i = JSON.parse(localStorage.getItem(storageKey + ":i") ?? "null"); if (i) { integ.current = i; setAwayCount(i.tabSwitches ?? 0); } } catch {}
      setState(init);
      questionShownAt.current = Date.now();
      setPhase("running");
    } catch { setError("Network error. Please try again."); }
    finally { setBusy(false); }
  }

  /* ── persistence + per-question time ──────────── */
  useEffect(() => { if (phase === "running") localStorage.setItem(storageKey, JSON.stringify(state)); }, [state, phase, storageKey]);

  const bankTime = useCallback(() => {
    const now = Date.now();
    const i = stateRef.current.current;
    const spent = (now - questionShownAt.current) / 1000;
    questionShownAt.current = now;
    return { ...stateRef.current.timeSpent, [i]: (stateRef.current.timeSpent[i] ?? 0) + spent };
  }, []);

  useEffect(() => {
    if (phase !== "running") return;
    const leave = () => { if (awayAt.current === null) { awayAt.current = Date.now(); integ.current.tabSwitches++; setAwayCount(integ.current.tabSwitches); } };
    const back = () => {
      if (awayAt.current !== null) { integ.current.hiddenSec += Math.round((Date.now() - awayAt.current) / 1000); awayAt.current = null; }
      try { localStorage.setItem(storageKey + ":i", JSON.stringify(integ.current)); } catch {}
    };
    const onVis = () => { if (document.hidden) { setState((s) => ({ ...s, timeSpent: bankTime() })); leave(); } else { questionShownAt.current = Date.now(); back(); } };
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", leave); window.addEventListener("focus", back);
    window.addEventListener("beforeunload", onUnload);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("blur", leave); window.removeEventListener("focus", back); window.removeEventListener("beforeunload", onUnload); };
  }, [phase, bankTime, storageKey]);

  /* ── server-anchored countdown ────────────────── */
  const submit = useCallback(async (auto = false) => {
    if (submitted.current) return;
    submitted.current = true; setBusy(true); setError("");
    const timeSpent = bankTime();
    const s = stateRef.current;
    if (awayAt.current !== null) { integ.current.hiddenSec += Math.round((Date.now() - awayAt.current) / 1000); awayAt.current = null; }
    // the student saw the questions in their own order; everything is saved against the ORIGINAL question numbers
    const answers: Record<string, string> = {}, visited: Record<number, boolean> = {}, times: Record<number, number> = {};
    qRef.current.forEach((q, pos) => {
      const a = s.answers[`q${pos + 1}`]; if (a !== undefined) answers[`q${q.n}`] = a;
      if (s.visited[pos]) visited[q.n - 1] = true;
      if (timeSpent[pos] !== undefined) times[q.n - 1] = timeSpent[pos];
    });
    try {
      const res = await fetch(`/api/exams/${exam.module}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers, visited, timeSpent: times, integrity: integ.current }),
      });
      const d = await res.json();
      if (d.success || res.status === 409) {
        localStorage.removeItem(storageKey); localStorage.removeItem(storageKey + ":i"); setConfirming(false); setPhase("done");
      } else { submitted.current = false; setError(d.message ?? "Submission failed"); if (auto) setTimeout(() => submit(true), 5000); }
    } catch {
      submitted.current = false; setError("No connection — your answers are saved on this device. Retrying…");
      setTimeout(() => submit(auto), 5000);
    } finally { setBusy(false); }
  }, [bankTime, exam.module, storageKey]);

  useEffect(() => {
    if (phase !== "running") return;
    const tick = () => {
      const left = Math.max(0, Math.round((endsAt.current - (Date.now() + clockSkew.current)) / 1000));
      setSecondsLeft(left);
      if (left === 0) submit(true);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [phase, submit]);

  /* ── answer helpers ───────────────────────────── */
  const q = questions[state.current];
  const key = `q${state.current + 1}`;
  const value = state.answers[key] ?? "";

  const go = (i: number) => setState((s) => ({ ...s, timeSpent: bankTime(), current: i, visited: { ...s.visited, [i]: true } }));
  const setAnswer = (v: string) => setState((s) => {
    const answers = { ...s.answers };
    if (v === "") delete answers[key]; else answers[key] = v;
    return { ...s, answers };
  });
  const toggleMulti = (opt: string) => {
    const set = new Set(value ? value.split(";") : []);
    set.has(opt) ? set.delete(opt) : set.add(opt);
    setAnswer([...set].sort().join(";"));
  };
  const typeNat = (ch: string) => {
    if (ch === "⌫") return setAnswer(value.slice(0, -1));
    if (ch === "-") return setAnswer(value.startsWith("-") ? value.slice(1) : "-" + value);
    if (ch === "." && value.includes(".")) return;
    if (value.length < 12) setAnswer(value + ch);
  };

  const stats = useMemo(() => {
    const answered = Object.keys(state.answers).length;
    const marked = Object.values(state.review).filter(Boolean).length;
    return { answered, marked, unanswered: questions.length - answered };
  }, [state, questions.length]);

  const sections = useMemo(() => [...new Set(questions.map((x) => x.section))], [questions]);

  /* ════════ screens ════════ */
  if (phase === "done") {
    return (
      <Center>
        <div className="card max-w-md text-center">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-3xl">✓</div>
          <h1 className="text-xl font-extrabold">{alreadySubmitted ? "Already submitted" : "Exam submitted"}</h1>
          <p className="mt-2 text-sm text-slate-600">{exam.name}</p>
          <p className="mt-1 text-sm text-slate-500">Your responses are saved. Results appear under <b>My results</b>.</p>
          <Link href="/dashboard" className="btn-primary mt-6 w-full">Back to dashboard</Link>
        </div>
      </Center>
    );
  }

  if (phase === "intro") {
    return (
      <Center>
        <div className="card w-full max-w-2xl">
          <Logo />
          <h1 className="mt-5 text-2xl font-extrabold">{exam.name}</h1>
          <p className="mt-1 text-sm text-slate-500">{exam.durationMin} minutes · {exam.totalQuestions} questions · {candidate.name} {candidate.stdId && `(${candidate.stdId})`}</p>

          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">For a fair exam: questions appear in a <b>different order for every student</b>, copying is disabled, and <b>leaving this window is recorded</b> for your faculty.</p>
          <ul className="mt-5 max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
            {exam.instructions.map((t, i) => <li key={i} className="flex gap-2"><span className="text-brand-500">•</span><span>{t}</span></li>)}
          </ul>

          {resuming ? (
            <p className="mt-5 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">You already started this exam. The timer kept running — resume now.</p>
          ) : (
            <>
              {exam.needsPassword && (
                <div className="mt-5"><label htmlFor="pw">Exam password</label>
                  <input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" /></div>
              )}
              <label className="mt-4 flex cursor-pointer items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="!h-4 !w-4 !p-0" /> I have read all the instructions.
              </label>
            </>
          )}
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="mt-6 flex gap-3">
            <Link href="/dashboard" className="btn-ghost">Cancel</Link>
            <button onClick={start} disabled={busy || (!resuming && (!agree || (exam.needsPassword && !password)))} className="btn-primary flex-1">
              {busy ? "Starting…" : resuming ? "Resume exam" : "Start examination"}
            </button>
          </div>
        </div>
      </Center>
    );
  }

  /* running */
  const low = secondsLeft <= 300;
  return (
    <div className="flex min-h-screen select-none flex-col" onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()} onPaste={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-brand-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{exam.name}</div>
          <div className="truncate text-xs text-brand-100/70">{candidate.name} · {candidate.stdId}</div>
        </div>
        <div className={`rounded-lg px-3 py-1.5 font-mono text-lg font-bold tabular-nums ${low ? "animate-pulse bg-red-500" : "bg-white/10"}`}>{fmt(secondsLeft)}</div>
        <button className="btn bg-white/10 text-white hover:bg-white/20 lg:hidden" onClick={() => setPaletteOpen(true)}>Palette</button>
      </header>

      {error && <p role="alert" className="bg-red-50 px-4 py-2 text-center text-sm text-red-700">{error}</p>}
      {awayCount > 0 && <p className="bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-800">You left the exam window {awayCount} time{awayCount > 1 ? "s" : ""}. This is recorded and your faculty can see it. Please stay on this page until you submit.</p>}

      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-6 p-4 lg:p-6">
        <main className="min-w-0 flex-1">
          <div className="mb-3 flex flex-wrap gap-2">
            {sections.map((s) => (
              <button key={s} onClick={() => go(questions.findIndex((x) => x.section === s))}
                className={`chip !px-3 !py-1.5 ${q.section === s ? "bg-brand-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{s}</button>
            ))}
          </div>

          <div className="card">
            <div className="mb-4 flex items-center justify-between text-sm">
              <span className="font-bold">Question {state.current + 1} <span className="font-normal text-slate-400">of {questions.length}</span></span>
              <span className="chip bg-slate-100 text-slate-600">{q.type === "NAT" ? "Numerical" : q.type === "MSQ" ? "One or more correct" : "Single correct"}</span>
            </div>

            {q.image && <img key={q.image} src={`/api/exams/${exam.module}/image/${q.image}`} alt={`Question ${state.current + 1}`} className="mx-auto mb-6 max-h-[60vh] w-auto max-w-full rounded-lg border border-slate-100" />}

            {q.type === "NAT" ? (
              <div className="mx-auto max-w-xs">
                <div className="mb-3 flex h-14 items-center justify-end rounded-xl border-2 border-slate-200 bg-slate-50 px-4 font-mono text-2xl">{value || <span className="text-slate-300">Enter value</span>}</div>
                <div className="grid grid-cols-3 gap-2">
                  {["7","8","9","4","5","6","1","2","3","0",".","-"].map((k) => <button key={k} onClick={() => typeNat(k)} className="btn-ghost !py-3 text-lg">{k}</button>)}
                  <button onClick={() => typeNat("⌫")} className="btn-ghost col-span-3 !py-2.5">⌫ Backspace</button>
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {q.options.map((opt) => {
                  const on = q.type === "MSQ" ? value.split(";").includes(opt) : value === opt;
                  return (
                    <button key={opt} onClick={() => (q.type === "MSQ" ? toggleMulti(opt) : setAnswer(on ? "" : opt))}
                      className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left font-semibold transition ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 hover:border-brand-100 hover:bg-slate-50"}`}>
                      <span className={`grid h-7 w-7 shrink-0 place-items-center text-xs ${q.type === "MSQ" ? "rounded-md" : "rounded-full"} ${on ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"}`}>{on ? "✓" : ""}</span>
                      Option {opt}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="btn-ghost" disabled={state.current === 0} onClick={() => go(state.current - 1)}>← Previous</button>
            <button className="btn-ghost" onClick={() => setAnswer("")} disabled={!value}>Clear</button>
            <button className={`btn-ghost ${state.review[state.current] ? "!border-violet-400 !bg-violet-50 !text-violet-700" : ""}`}
              onClick={() => setState((s) => ({ ...s, review: { ...s.review, [s.current]: !s.review[s.current] } }))}>
              {state.review[state.current] ? "★ Marked" : "☆ Mark for review"}
            </button>
            <div className="ml-auto flex gap-3">
              {state.current < questions.length - 1
                ? <button className="btn-primary" onClick={() => go(state.current + 1)}>Save &amp; next →</button>
                : <button className="btn-primary" onClick={() => setConfirming(true)}>Review &amp; submit</button>}
            </div>
          </div>
        </main>

        <aside className={`${paletteOpen ? "fixed inset-0 z-30 flex items-end bg-black/50 lg:static lg:block lg:bg-transparent" : "hidden lg:block"} lg:w-72`} onClick={() => setPaletteOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="card max-h-[80vh] w-full overflow-y-auto rounded-b-none lg:sticky lg:top-24 lg:rounded-2xl">
            <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
              <Stat n={stats.answered} label="Answered" tone="bg-emerald-100 text-emerald-700" />
              <Stat n={stats.unanswered} label="Left" tone="bg-slate-100 text-slate-600" />
              <Stat n={stats.marked} label="Marked" tone="bg-violet-100 text-violet-700" />
            </div>
            {sections.map((sec) => (
              <div key={sec} className="mb-3">
                <div className="mb-1.5 text-xs font-semibold uppercase text-slate-500">{sec}</div>
                <div className="grid grid-cols-6 gap-1.5">
                  {questions.map((x, i) => x.section !== sec ? null : (
                    <button key={i} onClick={() => { go(i); setPaletteOpen(false); }}
                      className={`relative grid h-9 place-items-center rounded-lg text-xs font-bold transition
                        ${state.answers[`q${i + 1}`] ? "bg-emerald-500 text-white" : state.visited[i] ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-500"}
                        ${i === state.current ? "ring-2 ring-brand-600 ring-offset-1" : ""}`}>
                      {i + 1}{state.review[i] && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-violet-500" />}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button className="btn-primary mt-2 w-full" onClick={() => setConfirming(true)}>Submit exam</button>
          </div>
        </aside>
      </div>

      {confirming && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/50 p-4">
          <div className="card w-full max-w-sm">
            <h2 className="text-lg font-extrabold">Submit your exam?</h2>
            <p className="mt-2 text-sm text-slate-600">
              {stats.answered} answered · {stats.unanswered} unanswered · {stats.marked} marked for review.<br />You can&apos;t change answers after submitting.
            </p>
            <div className="mt-5 flex gap-3">
              <button className="btn-ghost flex-1" onClick={() => setConfirming(false)} disabled={busy}>Keep working</button>
              <button className="btn-primary flex-1" onClick={() => submit()} disabled={busy}>{busy ? "Submitting…" : "Submit"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const Center = ({ children }: { children: React.ReactNode }) => <div className="grid min-h-screen place-items-center p-5">{children}</div>;
const Stat = ({ n, label, tone }: { n: number; label: string; tone: string }) => (
  <div className={`rounded-lg py-2 ${tone}`}><div className="text-base font-extrabold">{n}</div>{label}</div>
);

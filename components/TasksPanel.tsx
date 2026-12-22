"use client";
import { useState } from "react";
import { api, fmtDate, useApi } from "@/lib/client";

type Task = { id: number; title: string; task_type: string | null; subject: string | null; total_marks: number | null; due_date: string | null; due_time: string | null; attachment_link: string | null; description: string | null;
  submission: { submission_link: string | null; submission_text: string | null; submitted_at: string; marks_obtained: number | null; feedback: string | null; graded_at: string | null } | null };

export default function TasksPanel() {
  const { data, loading, reload } = useApi<{ tasks: Task[] }>("/api/tasks");
  const [open, setOpen] = useState<number | null>(null);
  const [form, setForm] = useState({ link: "", text: "" });
  const [msg, setMsg] = useState("");

  async function submit(t: Task) {
    setMsg("");
    const r = await api("/api/tasks", "POST", { task_id: t.id, submission_link: form.link, submission_text: form.text });
    if (!r.success) return setMsg(r.message ?? "Failed");
    setOpen(null); reload();
  }
  if (loading || !data) return <p className="text-sm text-slate-500">Loading tasks…</p>;
  if (!data.success) return <p className="card text-sm text-red-600">{data.message}</p>;
  if (!data.tasks.length) return <p className="card text-sm text-slate-500">No tasks assigned to you yet.</p>;

  return (
    <ul className="space-y-4">
      {data.tasks.map((t) => {
        const s = t.submission; const overdue = t.due_date && !s && new Date(t.due_date + "T23:59:59") < new Date();
        return (
          <li key={t.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-bold">{t.title}</div>
                <div className="mt-0.5 text-xs text-slate-500">{[t.task_type, t.subject, t.total_marks && `${t.total_marks} marks`].filter(Boolean).join(" · ")}{t.due_date && ` · due ${fmtDate(t.due_date)}`}</div>
              </div>
              {s?.graded_at ? <span className="chip bg-emerald-100 text-emerald-700">Graded{s.marks_obtained !== null && ` · ${s.marks_obtained}${t.total_marks ? `/${t.total_marks}` : ""}`}</span>
                : s ? <span className="chip bg-brand-50 text-brand-700">Submitted</span>
                : <span className={`chip ${overdue ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{overdue ? "Overdue" : "To do"}</span>}
            </div>
            {t.description && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{t.description}</p>}
            {t.attachment_link && <a href={t.attachment_link} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand-600 hover:underline">Open attachment ↗</a>}
            {s?.feedback && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><b>Feedback:</b> {s.feedback}</p>}
            {!s?.graded_at && (open === t.id ? (
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <input type="url" placeholder="Link to your work (Google Drive, etc.)" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
                <textarea rows={3} placeholder="…or type your answer" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
                {msg && <p role="alert" className="text-sm text-red-600">{msg}</p>}
                <div className="flex gap-3"><button className="btn-ghost" onClick={() => setOpen(null)}>Cancel</button><button className="btn-primary" onClick={() => submit(t)}>Submit</button></div>
              </div>
            ) : (
              <button className="btn-ghost mt-4" onClick={() => { setOpen(t.id); setMsg(""); setForm({ link: s?.submission_link ?? "", text: s?.submission_text ?? "" }); }}>{s ? "Edit submission" : "Submit work"}</button>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

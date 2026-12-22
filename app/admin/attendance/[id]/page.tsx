"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, fmtDate, useApi } from "@/lib/client";
import { Loading, Notice, PageHead } from "@/components/admin/ui";

type Row = { user_id: number; student_id: string; name: string; status: string; reason: string; assignment_submitted: boolean };
const OPTS = [["Present", "bg-emerald-500 text-white"], ["Late", "bg-amber-500 text-white"], ["Reason", "bg-sky-500 text-white"], ["Absent", "bg-red-500 text-white"]] as const;

export default function Mark() {
  const { id } = useParams<{ id: string }>();
  const { data, loading } = useApi<any>(`/api/admin/attendance?class_id=${id}`);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  useEffect(() => { if (data?.roster) setRows(data.roster); }, [data]);

  const upd = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const markAll = (status: string) => setRows((r) => r.map((x) => ({ ...x, status })));
  const unmarked = rows.filter((r) => !r.status).length;

  async function save() {
    if (unmarked) return setMsg({ kind: "error", text: `${unmarked} student(s) still have no status.` });
    setBusy(true);
    const r = await api("/api/admin/attendance", "POST", { class_id: Number(id), attendance_data: rows.map((x) => ({ user_id: x.user_id, status: x.status, reason: x.reason, assignment_submitted: x.assignment_submitted })) });
    setBusy(false); setMsg({ kind: r.success ? "ok" : "error", text: r.success ? "Attendance saved." : r.message ?? "Failed" });
  }

  if (loading || !data) return <Loading />;
  if (!data.success) return <p className="card text-sm text-red-600">{data.message}</p>;
  const c = data.class;
  const present = rows.filter((r) => r.status === "Present" || r.status === "Late").length;

  return (
    <>
      <PageHead title={`${c.subject}${c.topic ? ` — ${c.topic}` : ""}`} sub={`${c.session} · ${fmtDate(c.class_date)} · ${c.faculty_name}${data.markedAt ? ` · last saved ${fmtDate(data.markedAt)}` : ""}`}>
        <Link href="/admin/classes" className="btn-ghost">← Classes</Link>
      </PageHead>
      {msg && <div className="mb-4"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
      {!rows.length ? <p className="card text-sm text-slate-500">This class has no students. Assign the class to a batch (Classes → Edit) first.</p> : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="font-semibold">{present}/{rows.length} present</span>
            <button className="btn-ghost !py-1.5" onClick={() => markAll("Present")}>All present</button>
            <button className="btn-ghost !py-1.5" onClick={() => markAll("Absent")}>All absent</button>
          </div>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={r.user_id} className="card !py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><div className="font-semibold">{r.name}</div><div className="text-xs text-slate-500">{r.student_id}</div></div>
                  <div className="flex flex-wrap items-center gap-2">
                    {OPTS.map(([s, on]) => <button key={s} onClick={() => upd(i, { status: s })} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${r.status === s ? on : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}>{s}</button>)}
                    <label className="ml-2 flex items-center gap-1.5 !normal-case !tracking-normal !text-xs !font-medium !text-slate-600"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={r.assignment_submitted} onChange={(e) => upd(i, { assignment_submitted: e.target.checked })} />Assignment</label>
                  </div>
                </div>
                {(r.status === "Reason" || r.status === "Late") && <input className="mt-3" placeholder="Reason / remarks" value={r.reason} onChange={(e) => upd(i, { reason: e.target.value })} />}
              </li>
            ))}
          </ul>
          <div className="sticky bottom-0 mt-4 flex justify-end bg-gradient-to-t from-slate-50 py-4"><button className="btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save attendance"}</button></div>
        </>
      )}
    </>
  );
}

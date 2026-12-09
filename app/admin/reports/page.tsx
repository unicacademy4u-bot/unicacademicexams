"use client";
import { useMemo, useState } from "react";
import { downloadCsv, useApi } from "@/lib/client";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, Loading, PageHead, ProgrammeSelect, Table, Th } from "@/components/admin/ui";

export default function Reports() {
  const [prog, setProg] = useState(""); const [bat, setBat] = useState(""); const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const url = useMemo(() => `/api/admin/reports?${new URLSearchParams({ ...(prog && { programme_id: prog }), ...(bat && { batch_id: bat }), ...(from && { from }), ...(to && { to }) })}`, [prog, bat, from, to]);
  const { data, loading } = useApi<any>(url);
  const st = useStructure(); const progs = st.programmes;
  const list: any[] = data?.students ?? [];

  return (
    <>
      <PageHead title="Attendance report" sub="Percentage of classes attended per student (Present + Late).">
        <button className="btn-ghost" disabled={!list.length} onClick={() => downloadCsv("attendance-report.csv", [["Student ID", "Name", "Class", "Present", "Late", "Reason", "Absent", "Total", "%"], ...list.map((s) => [s.student_id, s.name, s.class_name, s.present, s.late, s.reason, s.absent, s.total, s.percent])])}>Download CSV</button>
      </PageHead>
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <ProgrammeSelect programmes={progs} value={prog} onChange={(v) => { setProg(v); setBat(""); }} />
        <BatchSelect batches={st.batches} programmeId={prog} value={bat} onChange={setBat} />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
      </div>
      {loading || !data ? <Loading /> : !list.length ? <Empty>No attendance has been marked for this selection.</Empty> : (
        <>
          <p className="mb-3 text-sm text-slate-500">{data.classesCounted} class(es) with attendance · lowest first</p>
          <Table>
            <thead className="border-b border-slate-100"><tr><Th>Student</Th><Th>Present</Th><Th>Late</Th><Th>Reason</Th><Th>Absent</Th><Th>Attendance</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((s) => (
                <tr key={s.student_id}>
                  <td className="px-4 py-2.5"><div className="font-semibold">{s.name}</div><div className="text-xs text-slate-500">{s.student_id} · {s.class_name}</div></td>
                  <td className="px-4 py-2.5">{s.present}</td><td className="px-4 py-2.5">{s.late}</td><td className="px-4 py-2.5">{s.reason}</td><td className="px-4 py-2.5">{s.absent}</td>
                  <td className="px-4 py-2.5"><div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><div className={s.percent >= 75 ? "h-full bg-emerald-500" : "h-full bg-red-400"} style={{ width: `${s.percent}%` }} /></div><span className={`text-xs font-bold ${s.percent >= 75 ? "text-emerald-600" : "text-red-500"}`}>{s.percent}%</span></div></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </>
  );
}

"use client";
import { useState } from "react";
import { fmtDate, useApi } from "@/lib/client";
import { Empty, Loading, PageHead, Table, Th } from "@/components/admin/ui";

export default function Audit() {
  const [q, setQ] = useState("");
  const { data, loading } = useApi<{ entries: any[] }>(`/api/admin/audit${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  const rows = data?.entries ?? [];
  return (
    <>
      <PageHead title="Audit log" sub="Who changed what — users, exams, answer keys, results, classes and tasks. Latest 300 entries." />
      <input className="mb-4 max-w-sm" placeholder="Search action, person or ID…" value={q} onChange={(e) => setQ(e.target.value)} />
      {loading || !data ? <Loading /> : !rows.length ? <Empty>Nothing recorded yet.</Empty> : (
        <Table><thead className="border-b border-slate-100"><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>On</Th><Th>Details</Th></tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((r) => (
            <tr key={r.id}><td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDate(r.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
              <td className="px-4 py-2.5 font-semibold">{r.user_name ?? "—"}</td><td className="px-4 py-2.5"><span className="chip bg-slate-100 font-mono text-slate-700">{r.action}</span></td>
              <td className="px-4 py-2.5 text-xs text-slate-500">{r.entity}{r.entity_id ? ` #${r.entity_id}` : ""}</td>
              <td className="max-w-xs truncate px-4 py-2.5 text-xs text-slate-500" title={r.details ? JSON.stringify(r.details) : ""}>{r.details ? JSON.stringify(r.details) : ""}</td></tr>))}</tbody></Table>)}
    </>
  );
}

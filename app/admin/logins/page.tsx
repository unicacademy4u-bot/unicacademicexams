"use client";
import { useMemo, useState } from "react";
import { fmtDate, useApi } from "@/lib/client";
import { Empty, Loading, PageHead, Table, Th } from "@/components/admin/ui";

const WHY: Record<string, string> = { ok: "Signed in", bad_password: "Wrong password", unknown_user: "Unknown ID", inactive: "Inactive account", locked: "Locked (too many tries)" };

export default function Logins() {
  const [q, setQ] = useState(""); const [failed, setFailed] = useState(false);
  const url = useMemo(() => `/api/admin/logins?${new URLSearchParams({ ...(q && { q }), ...(failed && { failed: "1" }) })}`, [q, failed]);
  const { data, loading } = useApi<{ logins: any[] }>(url);
  const rows = data?.logins ?? [];
  return (
    <>
      <PageHead title="Login activity" sub="Latest 200 sign-in attempts. Five wrong passwords for the same ID lock it for 15 minutes." />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input className="max-w-xs" placeholder="Search email / student ID" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={failed} onChange={(e) => setFailed(e.target.checked)} /> Failures only</label>
      </div>
      {loading || !data ? <Loading /> : !rows.length ? <Empty>No attempts recorded.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th>When</Th><Th>ID typed</Th><Th>User</Th><Th>Result</Th><Th>IP</Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-4 py-2.5 text-xs">{fmtDate(r.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</td>
                <td className="px-4 py-2.5 font-mono text-xs">{r.identifier}</td>
                <td className="px-4 py-2.5">{r.name ?? <span className="text-slate-400">—</span>}</td>
                <td className="px-4 py-2.5"><span className={`chip ${r.success ? "bg-emerald-100 text-emerald-700" : r.reason === "locked" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{WHY[r.reason] ?? r.reason}</span></td>
                <td className="px-4 py-2.5 text-xs text-slate-500">{r.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

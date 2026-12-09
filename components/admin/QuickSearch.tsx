"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";

type R = { user_id: number; name: string; std_id: string; class_name: string; user_role: string; active_status: boolean };

/** Type 2+ letters of a name / ID / email / mobile → jump straight to that person's page. */
export default function QuickSearch() {
  const [q, setQ] = useState(""); const [res, setRes] = useState<R[]>([]); const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 2) { setRes([]); return; }
    const id = setTimeout(async () => { const r = await api<{ results: R[] }>(`/api/admin/search?q=${encodeURIComponent(q)}`); if (r.success) { setRes(r.results); setOpen(true); } }, 250);
    return () => clearTimeout(id);
  }, [q]);
  useEffect(() => { const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("click", h); return () => document.removeEventListener("click", h); }, []);
  return (
    <div ref={box} className="relative">
      <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} placeholder="🔍 Find a student…" aria-label="Find a student" className="!border-white/20 !bg-white/10 !py-2 !text-sm !text-white placeholder:!text-slate-300 focus:!bg-white/20" />
      {open && q.trim().length >= 2 && (
        <ul className="absolute left-0 right-0 z-50 mt-1 max-h-80 overflow-auto rounded-xl bg-white p-1 text-ink shadow-xl ring-1 ring-slate-200">
          {!res.length && <li className="px-3 py-2 text-sm text-slate-500">No one found</li>}
          {res.map((r) => (
            <li key={r.user_id}><Link href={`/admin/users/${r.user_id}`} onClick={() => { setOpen(false); setQ(""); }} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-slate-100">
              <span><span className="font-semibold">{r.name}</span><span className="block text-xs text-slate-500">{r.std_id} · {r.class_name}</span></span>
              {r.user_role !== "student" && <span className="chip bg-brand-50 capitalize text-brand-700">{r.user_role}</span>}
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-extrabold">{title}</h1>{sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className={`card my-8 w-full ${wide ? "max-w-3xl" : "max-w-lg"}`} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

export const F = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <div><label>{label}</label>{children}{hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}</div>
);

export function Notice({ kind, children }: { kind: "error" | "ok" | "info"; children: React.ReactNode }) {
  const tone = kind === "error" ? "bg-red-50 text-red-700" : kind === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-brand-50 text-brand-700";
  return <p role={kind === "error" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm ${tone}`}>{children}</p>;
}

export const Stat = ({ label, value, tone = "text-brand-700", href }: { label: string; value: React.ReactNode; tone?: string; href?: string }) => {
  const inner = <div className="card transition hover:shadow-lg"><div className={`text-3xl font-extrabold ${tone}`}>{value}</div><div className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div></div>;
  return href ? <a href={href}>{inner}</a> : inner;
};

export const Empty = ({ children }: { children: React.ReactNode }) => <div className="card text-center text-sm text-slate-500">{children}</div>;
export const Loading = () => <p className="text-sm text-slate-500">Loading…</p>;

export function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 ${className}`}>{children}</th>;
}
export const Table = ({ children }: { children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-2xl bg-white shadow-card ring-1 ring-slate-100"><table className="w-full text-sm">{children}</table></div>
);

export function useToast() {
  const [t, setT] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  useEffect(() => { if (t?.kind === "ok") { const id = setTimeout(() => setT(null), 4000); return () => clearTimeout(id); } }, [t]);
  return { toast: t, show: (kind: "error" | "ok", text: string) => setT({ kind, text }), clear: () => setT(null) };
}

/** Programme <select> filled from /api/admin/programmes */
export function ProgrammeSelect({ value, onChange, programmes, allLabel = "All programmes", name }: { value: string | number | null | undefined; onChange: (v: string) => void; programmes: { programme_id: number; name: string }[]; allLabel?: string; name?: string }) {
  return (
    <select name={name} value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">{allLabel}</option>
      {programmes.map((p) => <option key={p.programme_id} value={p.programme_id}>{p.name}</option>)}
    </select>
  );
}

/** Batch <select>, optionally limited to one programme. */
export function BatchSelect({ value, onChange, batches, programmeId, allLabel = "All batches" }: { value: string | number | null | undefined; onChange: (v: string) => void; batches: { batch_id: number; programme_id: number; name: string; active: boolean }[]; programmeId?: string | number | null; allLabel?: string }) {
  const list = batches.filter((b) => (!programmeId || b.programme_id === Number(programmeId)) && (b.active || b.batch_id === Number(value)));
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
      <option value="">{allLabel}</option>
      {list.map((b) => <option key={b.batch_id} value={b.batch_id}>{b.name}</option>)}
    </select>
  );
}

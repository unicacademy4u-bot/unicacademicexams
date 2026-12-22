"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

const LABEL: Record<string, string> = { student: "Student", faculty: "Faculty", admin: "Admin", fsadmin: "Finance admin", staff: "Office staff" };

/** Shown only to people who hold more than one role. Choosing a role opens that portal. */
export default function RoleSwitcher({ roles, current, light = true }: { roles: string[]; current: string; light?: boolean }) {
  const router = useRouter(); const [busy, setBusy] = useState(false);
  if (roles.length < 2) return null;
  async function go(role: string) {
    if (role === current) return;
    setBusy(true);
    const r = await api<{ target: string }>("/api/auth/switch", "POST", { role });
    if (r.success) { router.push(r.target); router.refresh(); } else setBusy(false);
  }
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className={light ? "text-brand-100/70" : "text-slate-500"}>Role</span>
      <select value={current} disabled={busy} onChange={(e) => go(e.target.value)} aria-label="Switch role"
        className={`!w-auto !rounded-lg !py-1.5 !text-xs font-semibold ${light ? "!border-white/20 !bg-white/10 !text-white" : ""}`}>
        {roles.map((r) => <option key={r} value={r} className="text-ink">{LABEL[r] ?? r}</option>)}
      </select>
    </label>
  );
}

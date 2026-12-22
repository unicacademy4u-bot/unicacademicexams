"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import RoleSwitcher from "@/components/RoleSwitcher";
import Logo from "@/components/Logo";
import QuickSearch from "./QuickSearch";

type Item = { href: string; label: string; icon: string; roles: string[] };
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "", items: [{ href: "/admin", label: "Home", icon: "⌂", roles: ["admin", "faculty"] }] },
  { title: "People", items: [
    { href: "/admin/enquiries", label: "Enquiries", icon: "✆", roles: ["admin", "staff"] },
    { href: "/admin/users", label: "Users", icon: "☺", roles: ["admin"] },
    { href: "/admin/students", label: "Students", icon: "☺", roles: ["staff"] },
    { href: "/admin/programmes", label: "Programmes", icon: "◈", roles: ["admin"] },
    { href: "/admin/academics", label: "Batches & subjects", icon: "▦", roles: ["admin"] } ] },
  { title: "Teaching", items: [
    { href: "/admin/timetable", label: "Timetable", icon: "▥", roles: ["admin"] },
    { href: "/admin/classes", label: "Classes & attendance", icon: "▤", roles: ["admin", "faculty"] },
    { href: "/admin/tasks", label: "Homework & tasks", icon: "✓", roles: ["admin", "faculty"] },
    { href: "/admin/announcements", label: "Announcements", icon: "✉", roles: ["admin", "faculty"] },
    { href: "/admin/reports", label: "Attendance report", icon: "◔", roles: ["admin", "faculty"] } ] },
  { title: "Finance", items: [
    { href: "/admin/fees", label: "Collect fees", icon: "₹", roles: ["fsadmin", "staff"] },
    { href: "/admin/fees/plans", label: "Fee plans", icon: "☷", roles: ["fsadmin"] },
    { href: "/admin/fees/reports", label: "Fee reports", icon: "▨", roles: ["fsadmin"] } ] },
  { title: "Exams", items: [{ href: "/admin/exams", label: "Exams & results", icon: "✎", roles: ["admin", "faculty"] }] },
  { title: "System", items: [
    { href: "/admin/logins", label: "Login activity", icon: "⚿", roles: ["admin"] },
    { href: "/admin/audit", label: "Audit log", icon: "☰", roles: ["admin"] } ] },
];

export default function AdminShell({ user, children }: { user: { name: string; role: string; roles: string[] }; children: React.ReactNode }) {
  const path = usePathname(); const router = useRouter(); const [open, setOpen] = useState(false);
  const active = (h: string) => (h === "/admin" ? path === h : h === "/admin/fees" ? path === h || path.startsWith("/admin/fees/student") || path.startsWith("/admin/fees/receipt") : path.startsWith(h));
  // the finance admin and office staff have no general "Home" — theirs is fee collection / enquiries
  useEffect(() => { if (user.role === "fsadmin" && path === "/admin") router.replace("/admin/fees"); if (user.role === "staff" && path === "/admin") router.replace("/admin/enquiries"); }, [user.role, path, router]);
  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); router.push("/"); router.refresh(); }

  const nav = (
    <nav className="space-y-4 p-3">
      {GROUPS.map((g) => {
        const items = g.items.filter((n) => n.roles.includes(user.role)); if (!items.length) return null;
        return (
          <div key={g.title || "top"}>
            {g.title && <div className="mb-1 px-3 text-[11px] font-bold uppercase tracking-wider text-brand-100/40">{g.title}</div>}
            <div className="flex flex-col gap-0.5">{items.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${active(n.href) ? "bg-white/15 text-white" : "text-brand-100/70 hover:bg-white/10 hover:text-white"}`}>
                <span className="w-5 text-center">{n.icon}</span>{n.label}
              </Link>))}</div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col bg-brand-900 lg:flex print:!hidden">
        <div className="p-5 pb-3"><Logo light /></div>
        {user.role === "admin" && <div className="px-4 pb-1"><QuickSearch /></div>}
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="border-t border-white/10 p-4 text-xs text-brand-100/70">
          <div className="font-semibold text-white">{user.name}</div><div>{({ fsadmin: "Finance admin", staff: "Office staff" } as Record<string, string>)[user.role] ?? user.role[0].toUpperCase() + user.role.slice(1)}</div>
          <div className="mt-3 space-y-3"><RoleSwitcher roles={user.roles} current={user.role} /><button onClick={logout} className="rounded-lg bg-white/10 px-2.5 py-1.5 hover:bg-white/20">Log out</button></div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between bg-brand-900 px-4 py-3 text-white lg:hidden print:!hidden">
          <Logo light /><button onClick={() => setOpen(!open)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm" aria-label="Menu">{open ? "✕" : "☰"}</button>
        </header>
        {open && <div className="bg-brand-900 lg:hidden print:!hidden">{user.role === "admin" && <div className="px-4 pt-3"><QuickSearch /></div>}{nav}<div className="space-y-3 p-3 text-xs text-white"><RoleSwitcher roles={user.roles} current={user.role} /><button onClick={logout} className="rounded-lg bg-white/10 px-3 py-2">Log out</button></div></div>}
        <main className="mx-auto max-w-6xl p-5 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Logo from "./Logo";
import ExamsPanel from "./ExamsPanel";
import ResultsPanel from "./ResultsPanel";
import AttendancePanel from "./AttendancePanel";
import TasksPanel from "./TasksPanel";
import HomePanel, { type HomeData } from "./HomePanel";
import ProfilePanel from "./ProfilePanel";
import { api } from "@/lib/client";
import type { PublicExam } from "@/lib/exams";

export type Tab = "home" | "exams" | "results" | "tasks" | "attendance" | "profile";
const TABS: [Tab, string][] = [["home", "Home"], ["exams", "Exams"], ["results", "My results"], ["tasks", "Homework"], ["attendance", "Attendance"], ["profile", "Profile"]];

export default function Dashboard({ user, exams }: { user: { name: string; stdId: string; className: string; role: string; programme: string; batch: string }; exams: PublicExam[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("home");
  const [home, setHome] = useState<HomeData | null>(null);
  const [homeErr, setHomeErr] = useState("");
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    const r = await api<HomeData>("/api/me/home");
    if (r.success) { setHome(r); setUnread(r.unread); setHomeErr(""); } else setHomeErr(r.message ?? "Could not load");
  }, []);
  useEffect(() => { load(); }, [load]);

  // looking at Home counts as having read the notifications (the NEW tags stay visible until you leave)
  useEffect(() => {
    if (tab !== "home" || !unread) return;
    const id = setTimeout(() => { api("/api/me/seen", "POST"); setUnread(0); }, 2500);
    return () => clearTimeout(id);
  }, [tab, unread]);

  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); router.push("/"); router.refresh(); }

  return (
    <div className="min-h-screen">
      <header className="bg-brand-900 text-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Logo light />
          <div className="flex items-center gap-3 sm:gap-4">
            <button onClick={() => setTab("home")} className="relative rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" aria-label={`Notifications${unread ? `, ${unread} new` : ""}`}>
              🔔{unread > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-gold-400 px-1 text-[11px] font-black text-brand-900">{unread > 9 ? "9+" : unread}</span>}
            </button>
            <button onClick={() => setTab("profile")} className="hidden text-right text-xs sm:block">
              <div className="font-semibold">{user.name}</div>
              <div className="text-brand-100/70">{[user.stdId, user.batch || user.programme || user.className].filter(Boolean).join(" · ")}</div>
            </button>
            {user.role !== "student" && <Link href="/admin" className="rounded-lg bg-gold-400 px-3 py-1.5 text-xs font-bold text-brand-900">Staff portal</Link>}
            <button onClick={logout} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">Log out</button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-5">
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className={`shrink-0 rounded-t-xl px-4 py-2.5 text-sm font-semibold transition ${tab === id ? "bg-slate-50 text-brand-700" : "text-brand-100/80 hover:text-white"}`}>{label}</button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {tab === "home" && <HomePanel firstName={user.name.split(" ")[0]} user={user} data={home} error={homeErr} onGo={setTab} onRefresh={load} />}
        {tab === "exams" && <ExamsPanel exams={exams} onViewResults={() => setTab("results")} />}
        {tab === "results" && <ResultsPanel />}
        {tab === "tasks" && <TasksPanel />}
        {tab === "attendance" && <AttendancePanel />}
        {tab === "profile" && <ProfilePanel />}
      </main>
    </div>
  );
}

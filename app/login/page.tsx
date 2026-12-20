import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, homeFor } from "@/lib/auth";
import AuthForm from "@/components/AuthForm";
import Logo from "@/components/Logo";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = { title: "Login · UNIC Academy" };

export default async function LoginPage({ searchParams }: { searchParams: { mode?: string } }) {
  const u = await currentUser().catch(() => null);
  if (u) redirect(homeFor(u.role));
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-500/20 blur-3xl" />
        <Logo light />
        <div className="relative">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-gold-400">Since {SITE.since} · {SITE.place}</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight">Empowering students for<br /><span className="text-gold-400">GATE · IIT JAM · JEE · NEET</span></h1>
          <p className="mt-4 max-w-md text-slate-300">Expert faculty, personal mentoring and regular evaluation — from the basics to advanced level, in online and offline classes.</p>
          <ul className="mt-6 grid max-w-md grid-cols-2 gap-x-6 gap-y-2 text-sm text-slate-200">
            {SITE.why.map(([t]) => <li key={t} className="flex items-center gap-2"><span className="text-gold-400">✓</span>{t}</li>)}
          </ul>
          <div className="mt-8 flex max-w-md gap-8">
            {SITE.stats.filter(([, l]) => l !== "Founded").map(([n, l]) => <div key={l}><div className="text-2xl font-extrabold text-gold-400">{n}</div><div className="text-xs uppercase tracking-wide text-slate-300">{l}</div></div>)}
          </div>
        </div>
        <div className="relative space-y-3"><p className="text-sm font-bold tracking-[0.15em] text-gold-400">{SITE.tagline}</p><Link href="/" className="block text-sm text-slate-300 hover:text-gold-400">← About UNIC Academy</Link></div>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden"><Logo /><Link href="/" className="text-sm font-semibold text-brand-600">Home</Link></div>
          <AuthForm initialMode={searchParams.mode === "enquiry" || searchParams.mode === "register" ? "enquiry" : "login"} />
        </div>
      </section>
    </main>
  );
}

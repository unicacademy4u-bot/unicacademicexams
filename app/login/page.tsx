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
          <h1 className="text-4xl font-extrabold leading-tight">Practise like it&apos;s<br />the real exam.</h1>
          <p className="mt-4 max-w-md text-slate-300">Weekly tests, question-wise review, class attendance and tasks — all in one login.</p>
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

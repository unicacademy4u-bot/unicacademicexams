import Link from "next/link";
import { currentUser, homeFor } from "@/lib/auth";
import { SITE as S } from "@/lib/site";
import HowItWorks from "@/components/HowItWorks";

export const dynamic = "force-dynamic";

const NAV = [["About", "#about"], ["Programs", "#programs"], ["Results", "#stories"], ["YouTube", "#youtube"], ["Founder", "#founder"], ["Contact", "#contact"]];

const Section = ({ id, title, sub, children, tone = "white" }: { id: string; title: string; sub?: string; children: React.ReactNode; tone?: "white" | "soft" | "navy" }) => (
  <section id={id} className={`scroll-mt-16 px-5 py-16 ${tone === "navy" ? "bg-navy-800 text-white" : tone === "soft" ? "bg-slate-50" : "bg-white"}`}>
    <div className="mx-auto max-w-6xl">
      <h2 className="text-3xl font-extrabold">{title}</h2>
      {sub && <p className={`mt-2 max-w-2xl ${tone === "navy" ? "text-slate-300" : "text-slate-600"}`}>{sub}</p>}
      <div className="mt-8">{children}</div>
    </div>
  </section>
);
const Dot = () => <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />;

export default async function Home() {
  const user = await currentUser().catch(() => null);
  const home = user ? homeFor(user.role) : null;

  return (
    <div className="bg-white text-ink">
      {/* header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-navy-900/95 text-white backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gold-400 font-black text-navy-900">U</span>
            <span className="leading-tight"><span className="block text-sm font-extrabold tracking-wide">{S.name.toUpperCase()}</span><span className="block text-[11px] text-slate-300">Since {S.since} · Tirunelveli</span></span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-semibold text-slate-200 lg:flex">{NAV.map(([l, h]) => <a key={h} href={h} className="hover:text-gold-400">{l}</a>)}</nav>
          <div className="flex items-center gap-2">
            {home ? <Link href={home} className="rounded-xl bg-gold-400 px-4 py-2 text-sm font-bold text-navy-900 hover:bg-gold-500">Go to my portal →</Link> : (
              <>
                <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/30 hover:bg-white/10">Login</Link>
                <Link href="/login?mode=enquiry" className="rounded-xl bg-gold-400 px-4 py-2 text-sm font-bold text-navy-900 hover:bg-gold-500">Enquiry</Link>
              </>
            )}
          </div>
        </div>
        <nav className="flex gap-5 overflow-x-auto border-t border-white/10 px-5 py-2 text-xs font-semibold text-slate-200 lg:hidden">{NAV.map(([l, h]) => <a key={h} href={h} className="shrink-0 hover:text-gold-400">{l}</a>)}</nav>
      </header>

      {/* hero */}
      <section className="relative overflow-hidden bg-navy-900 px-5 pb-20 pt-16 text-white">
        <div className="absolute -right-24 -top-32 h-96 w-96 rounded-full bg-gold-500/15 blur-3xl" /><div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-navy-700/60 blur-3xl" />
        <div className="relative mx-auto max-w-6xl">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-gold-400">{S.tagline}</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">UNIC <span className="text-gold-400">Academy</span><span className="mt-2 block text-2xl font-bold text-slate-200 sm:text-3xl">{S.headline}</span></h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">{S.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={home ?? "/login"} className="rounded-xl bg-gold-400 px-6 py-3 font-bold text-navy-900 hover:bg-gold-500">{home ? "Open my portal" : "Student login"}</Link>
            {!home && <Link href="/login?mode=enquiry" className="rounded-xl px-6 py-3 font-semibold ring-1 ring-white/40 hover:bg-white/10">Admission enquiry</Link>}
            <a href="#about" className="rounded-xl px-6 py-3 font-semibold text-slate-200 hover:text-gold-400">About us ↓</a>
            {!home && <HowItWorks label="How admission works" light />}
          </div>
          <dl className="mt-14 grid max-w-2xl grid-cols-2 gap-4 sm:grid-cols-4">
            {S.stats.map(([n, l]) => <div key={l} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10"><dt className="text-3xl font-extrabold text-gold-400">{n}</dt><dd className="text-sm text-slate-300">{l}</dd></div>)}
          </dl>
        </div>
      </section>

      {/* the three pillars */}
      <section aria-label={S.tagline} className="border-y border-gold-400/30 bg-gold-400">
        <div className="mx-auto grid max-w-6xl divide-y divide-navy-900/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {S.pillars.map(([word, icon, text]) => (
            <div key={word} className="px-6 py-6 text-navy-900">
              <div className="flex items-center gap-2 text-xl font-black tracking-wide"><span aria-hidden>{icon}</span>{word}</div>
              <p className="mt-1 text-sm font-medium text-navy-800/80">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <Section id="about" title={`About ${S.name}`} sub={`From 4 students in ${S.since} to 1000+ learners today — built on clarity, confidence and the will to conquer.`} tone="white">
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-navy-800 p-7 text-white"><h3 className="text-lg font-bold text-gold-400">Vision</h3><p className="mt-3 text-slate-200">{S.vision}</p></div>
          <div className="rounded-2xl bg-gold-400/15 p-7 ring-1 ring-gold-400/40"><h3 className="text-lg font-bold text-navy-800">Mission</h3><ul className="mt-3 space-y-2.5">{S.mission.map((m) => <li key={m} className="flex gap-3 text-slate-700"><Dot />{m}</li>)}</ul></div>
        </div>
        <h3 className="mb-5 mt-14 text-xl font-bold">Why UNIC?</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {S.why.map(([t, d], i) => <div key={t} className="card"><div className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-navy-800 text-sm font-extrabold text-gold-400">{i + 1}</div><div className="font-bold">{t}</div><p className="mt-1 text-sm text-slate-600">{d}</p></div>)}
        </div>
      </Section>

      <Section id="programs" title="Programs offered" tone="soft" sub="Classroom and online batches, from basics to advanced level.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{S.programs.map((p) => <div key={p} className="rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-slate-100"><div className="text-xl font-extrabold text-navy-800">{p}</div></div>)}</div>
        <div className="mt-5 flex flex-wrap gap-3">{S.modes.map((m) => <span key={m} className="chip bg-navy-800 !px-4 !py-2 text-sm text-white">{m}</span>)}</div>
      </Section>

      <Section id="portal" title="Your student portal" sub="Everything you need after you join — in one login.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{S.portal.map(([t, d]) => <div key={t} className="card"><div className="font-bold text-navy-800">{t}</div><p className="mt-2 text-sm text-slate-600">{d}</p></div>)}</div>
        <Link href={home ?? "/login"} className="btn-primary mt-8 !bg-navy-800 !px-6 hover:!bg-navy-900">{home ? "Open my portal →" : "Login to the portal →"}</Link>
      </Section>

      <Section id="stories" title="Student success stories" tone="navy" sub="Learners who moved on to top institutions and careers.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {S.stories.map((s) => (
            <div key={s.name} className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
              <div className="mb-4 grid h-12 w-12 place-items-center rounded-full bg-gold-400 text-lg font-black text-navy-900">{s.name[0]}</div>
              <div className="text-lg font-bold">{s.name}</div><div className="mt-1 text-sm text-slate-300">{s.result}</div>
              {s.via && <span className="chip mt-3 bg-gold-400/20 text-gold-400">{s.via}</span>}
            </div>
          ))}
        </div>
      </Section>

      <Section id="youtube" title="Free education on YouTube" sub={S.youtube.blurb} tone="soft">
        <div className="grid gap-5 md:grid-cols-2">
          {S.youtube.channels.map((c) => (
            <a key={c.url} href={c.url} target="_blank" rel="noreferrer" className="card flex items-center gap-4 transition hover:shadow-lg">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-red-600 text-xl text-white" aria-hidden>▶</span>
              <span><span className="block text-lg font-bold">{c.name}</span><span className="block text-sm text-slate-600">{c.about}</span><span className="mt-1 block text-xs font-semibold text-red-600">{c.handle} ↗</span></span>
            </a>
          ))}
        </div>
        <div className="mt-6 grid max-w-md grid-cols-2 gap-4">{[["1100+", "Videos published"], ["Tamil & English", "Global learners"]].map(([a, b]) => <div key={b} className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-100"><div className="text-2xl font-extrabold text-navy-800">{a}</div><div className="text-xs text-slate-500">{b}</div></div>)}</div>
      </Section>

      <Section id="founder" title="About the founder">
        <div className="grid gap-8 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="grid h-20 w-20 place-items-center rounded-2xl bg-navy-800 text-3xl font-black text-gold-400">A</div>
            <h3 className="mt-4 text-2xl font-extrabold">{S.founder.name}</h3>
            <p className="mt-1 text-sm font-semibold text-navy-700">{S.founder.line}</p>
            <p className="mt-4 text-slate-600">{S.founder.about}</p>
            <div className="mt-4 flex flex-wrap gap-2">{S.founder.roles.map((r) => <span key={r} className="chip bg-navy-800 text-white">{r}</span>)}</div>
            <blockquote className="mt-6 border-l-4 border-gold-400 pl-4 italic text-slate-600">“{S.founder.quote}”</blockquote>
          </div>
          <div className="space-y-6 lg:col-span-3">
            <div><h4 className="mb-3 font-bold">Major achievements</h4><div className="grid gap-3 sm:grid-cols-2">{S.founder.achievements.map(([t, d]) => <div key={t} className="rounded-xl bg-gold-400/15 p-4 ring-1 ring-gold-400/40"><div className="font-bold text-navy-800">{t}</div><div className="text-sm text-slate-600">{d}</div></div>)}</div></div>
            <div><h4 className="mb-3 font-bold">Education</h4><ul className="space-y-2">{S.founder.education.map(([t, d]) => <li key={t} className="flex gap-3"><Dot /><span><b>{t}</b> <span className="text-sm text-slate-500">— {d}</span></span></li>)}</ul></div>
            <div><h4 className="mb-3 font-bold">Technical skills</h4><div className="flex flex-wrap gap-2">{S.founder.skills.map((k) => <span key={k} className="chip bg-slate-100 text-slate-700">{k}</span>)}</div></div>
          </div>
        </div>
      </Section>

      <Section id="contact" title="Contact" tone="navy" sub="Visit us, call or write — we'll be happy to guide you.">
        <div className="grid gap-4 md:grid-cols-3">
          {[["Location", S.contact.place, null], ["Email", S.contact.email, `mailto:${S.contact.email}`], ["Phone", S.contact.phone, `tel:${S.contact.phone.replace(/\s/g, "")}`]].map(([k, v, href]) => (
            <div key={k as string} className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10"><div className="text-xs font-semibold uppercase tracking-wider text-gold-400">{k}</div>{href ? <a href={href as string} className="mt-2 block text-lg font-bold hover:text-gold-400">{v}</a> : <div className="mt-2 text-lg font-bold">{v}</div>}</div>
          ))}
        </div>
      </Section>

      <footer className="bg-navy-900 px-5 py-8 text-sm text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>{S.name} · {S.place}</span>
          <span className="flex gap-5"><a href="#about" className="hover:text-gold-400">Home</a><a href="#programs" className="hover:text-gold-400">Courses</a><a href="#stories" className="hover:text-gold-400">Results</a><a href="#contact" className="hover:text-gold-400">Contact</a><Link href="/login" className="hover:text-gold-400">Login</Link></span>
          <span>© {new Date().getFullYear()} {S.name} · All rights reserved · {S.tagline}</span>
        </div>
      </footer>
    </div>
  );
}

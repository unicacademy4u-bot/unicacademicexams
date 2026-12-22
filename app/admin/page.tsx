"use client";
import Link from "next/link";
import { useApi } from "@/lib/client";
import { fmtDate } from "@/lib/client";
import { Loading, PageHead } from "@/components/admin/ui";

const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : "");

function Attn({ n, label, href, cta }: { n: number | string; label: string; href: string; cta: string }) {
  return (
    <Link href={href} className="card flex items-center justify-between gap-4 transition hover:shadow-lg">
      <div className="flex items-center gap-4"><span className="grid h-11 w-11 place-items-center rounded-xl bg-amber-100 text-lg font-extrabold text-amber-700">{n}</span><span className="text-sm font-semibold">{label}</span></div>
      <span className="shrink-0 text-xs font-bold text-brand-600">{cta} →</span>
    </Link>
  );
}

export default function Home() {
  const { data, loading } = useApi<any>("/api/admin/overview");
  if (loading || !data) return <Loading />;
  if (!data.success) return <p className="card text-sm text-red-600">{data.message}</p>;
  const hour = new Date().getHours(), hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  /* ───────── faculty: my day ───────── */
  if (data.role === "faculty") {
    const nothing = !data.today.length && !data.unmarked.length && !data.toGrade.length;
    return (
      <>
        <PageHead title={`${hello}, ${data.name.split(" ")[0]}`} sub="Your classes, attendance and homework at a glance.">
          <Link href="/admin/classes" className="btn-ghost">My classes</Link><Link href="/admin/tasks" className="btn-primary">+ Give homework</Link>
        </PageHead>

        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Today&apos;s classes</h2>
          {!data.today.length ? <p className="card text-sm text-slate-500">You have no classes today.</p> : (
            <ul className="space-y-3">{data.today.map((c: any) => (
              <li key={c.id} className="card flex flex-wrap items-center justify-between gap-3 !py-4">
                <div><div className="font-bold">{c.subject}{c.topic && <span className="font-normal text-slate-500"> — {c.topic}</span>}</div><div className="text-sm text-slate-500">{hhmm(c.start_time)}–{hhmm(c.end_time)} · {c.session}{c.class_status && c.class_status !== "Scheduled" ? ` · ${c.class_status}` : ""}</div></div>
                <div className="flex items-center gap-3">{c.marked > 0 ? <span className="chip bg-emerald-100 text-emerald-700">✓ {c.marked} marked</span> : <span className="chip bg-amber-100 text-amber-700">Attendance not marked</span>}<Link href={`/admin/attendance/${c.id}`} className="btn-primary !py-2">{c.marked ? "Edit attendance" : "Mark attendance"}</Link></div>
              </li>))}</ul>
          )}
        </section>

        {data.unmarked.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-3 text-lg font-bold">Attendance still to mark <span className="chip ml-1 bg-amber-100 text-amber-700">{data.unmarked.length}</span></h2>
            <ul className="space-y-2">{data.unmarked.slice(0, 8).map((c: any) => (
              <li key={c.id} className="card flex flex-wrap items-center justify-between gap-3 !py-3"><span className="text-sm"><b>{c.subject}</b> · {c.session} · {fmtDate(c.class_date)}</span><Link href={`/admin/attendance/${c.id}`} className="btn-ghost !py-1.5">Mark now</Link></li>))}</ul>
          </section>
        )}

        <section className="mb-8">
          <h2 className="mb-3 text-lg font-bold">Student work to review {data.ungradedTotal > 0 && <span className="chip ml-1 bg-amber-100 text-amber-700">{data.ungradedTotal}</span>}</h2>
          {!data.toGrade.length ? <p className="card text-sm text-slate-500">Nothing waiting to be graded. 🎉 <Link href="/admin/tasks" className="font-semibold text-brand-600 underline">Give new homework</Link></p> : (
            <ul className="space-y-2">{data.toGrade.map((t: any) => (
              <li key={t.id} className="card flex flex-wrap items-center justify-between gap-3 !py-3"><span className="text-sm"><b>{t.title}</b> · {t.ungraded} of {t.submitted} submissions not graded</span><Link href="/admin/tasks" className="btn-primary !py-1.5">Grade</Link></li>))}</ul>
          )}
        </section>
        {nothing && <p className="text-center text-sm text-slate-400">All clear for today.</p>}
      </>
    );
  }

  /* ───────── admin ───────── */
  const a = data.attention, c = data.counts;
  const pending = data.setup.filter((s: any) => !s.done);
  const anyAttention = a.newEnquiries || a.followUps || a.noBatch || a.needsKey.length || a.notPublished.length || a.classesNoAttendance || a.ungraded;
  return (
    <>
      <PageHead title={`${hello}, ${data.name.split(" ")[0]}`} sub="Here is what needs your attention today.">
        <Link href="/admin/users" className="btn-ghost">+ Add student</Link><Link href="/admin/announcements" className="btn-ghost">+ Announcement</Link><Link href="/admin/exams" className="btn-primary">+ New exam</Link>
      </PageHead>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Active students", c.students, "/admin/users"], ["Exams open now", c.openExams, "/admin/exams"], ["Classes today", c.classesToday, "/admin/classes"], ["Staff", c.staff, "/admin/users"]].map(([l, v, h]) => (
          <Link key={l as string} href={h as string} className="card transition hover:shadow-lg"><div className="text-3xl font-extrabold text-brand-700">{v}</div><div className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div></Link>))}
      </div>

      <section className="mb-8">
        <h2 className="mb-3 text-lg font-bold">Needs attention</h2>
        {!anyAttention ? <p className="card text-sm text-emerald-700">✓ Everything is up to date.</p> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {a.newEnquiries > 0 && <Attn n={a.newEnquiries} label="new admission enquiries to call back" href="/admin/enquiries" cta="Open" />}
            {a.followUps > 0 && <Attn n={a.followUps} label="enquiry follow-ups due today or overdue" href="/admin/enquiries" cta="Follow up" />}
            {a.needsKey.map((e: any) => <Attn key={e.module} n={e.submissions} label={`${e.name} — ${e.submissions} submissions, no answer key yet`} href={`/admin/exams/${e.module}`} cta="Upload key" />)}
            {a.notPublished.map((e: any) => <Attn key={e.module} n="!" label={`${e.name} — results not published to students`} href={`/admin/exams/${e.module}`} cta="Publish" />)}
            {a.noBatch > 0 && <Attn n={a.noBatch} label="students are not in a batch" href="/admin/users?batch_id=none" cta="Assign" />}
            {a.classesNoAttendance > 0 && <Attn n={a.classesNoAttendance} label="classes today without attendance" href="/admin/classes" cta="Open" />}
            {a.ungraded > 0 && <Attn n={a.ungraded} label="homework submissions waiting to be graded" href="/admin/tasks" cta="Review" />}
          </div>
        )}
      </section>

      {pending.length > 0 && (
        <section className="card">
          <h2 className="font-bold">Getting set up <span className="text-sm font-normal text-slate-500">— {data.setup.length - pending.length} of {data.setup.length} done</span></h2>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: `${((data.setup.length - pending.length) / data.setup.length) * 100}%` }} /></div>
          <ul className="mt-4 space-y-2">{data.setup.map((s: any) => (
            <li key={s.key}><Link href={s.href} className={`flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50 ${s.done ? "text-slate-400 line-through" : "font-semibold"}`}><span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${s.done ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-500"}`}>{s.done ? "✓" : ""}</span>{s.label}</Link></li>))}</ul>
        </section>
      )}

      <section className="card mt-8">
        <h2 className="font-bold">After an exam ends</h2>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
          <li>Open <Link href="/admin/exams" className="font-semibold text-brand-600 underline">Exams &amp; results</Link> and pick the exam.</li>
          <li>Paste or upload the answer key and press <b>Save key &amp; process results</b>.</li>
          <li>Marks, ranks and every student&apos;s question-wise review are produced automatically. Tick <b>Publish</b> to show them to students.</li>
        </ol>
      </section>
    </>
  );
}

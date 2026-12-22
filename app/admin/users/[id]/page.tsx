"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { fmtDate, useApi } from "@/lib/client";
import { Loading, PageHead } from "@/components/admin/ui";
import { studyLabel } from "@/lib/study";
import { slotLabel } from "@/lib/timeslot";

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

export default function Student360() {
  const { id } = useParams<{ id: string }>();
  const { data: d, loading } = useApi<any>(`/api/admin/students/${id}`);
  if (loading || !d) return <Loading />;
  if (!d.success) return <p className="card text-sm text-red-600">{d.message}</p>;
  const u = d.user, a = d.attendance;
  const Row = ({ k, v }: { k: string; v: any }) => <div><dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</dt><dd className="break-words text-sm font-semibold">{v || "—"}</dd></div>;

  return (
    <>
      <PageHead title={u.name} sub={`${u.user_role} · ID ${u.std_id ?? "—"}${u.active_status ? "" : " · INACTIVE"}`}>
        <Link href="/admin/users" className="btn-ghost">← Users</Link>
        <a href={`mailto:${u.email_id}`} className="btn-ghost">Email</a>
        {u.mobile && <a href={`tel:${u.mobile}`} className="btn-ghost">Call</a>}
        {u.user_role === "student" && <a href={`/api/admission-pdf/${u.user_id}?download=1`} className="btn-primary">📄 Admission form (PDF)</a>}
      </PageHead>

      <section className="card mb-6">
        {u.photo_at && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/photo/user/${u.user_id}?v=${encodeURIComponent(u.photo_at)}`} alt={`${u.name} photo`} className="mb-4 h-32 w-24 rounded-xl object-cover ring-2 ring-gold-400" />}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <Row k="Programme" v={d.programme} /><Row k="Batch" v={d.batch} /><Row k="Class" v={u.class_name} /><Row k="School" v={u.school_name} />
          <Row k="Email" v={u.email_id} /><Row k="Mobile" v={u.mobile} /><Row k="Date of birth" v={u.dob ? fmtDate(u.dob) : ""} /><Row k="Joined" v={u.joined_on ? fmtDate(u.joined_on) : ""} />
          <Row k="Mode of studying" v={studyLabel(u.study_mode, u.study_place)} /><Row k="Guardian" v={u.guardian_name} /><Row k="Guardian mobile" v={u.guardian_mobile} /><Row k="Last login" v={u.last_login_at ? fmtDate(u.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never"} /><Row k="Centre" v={u.school_venue} /><Row k="Preferred time slot" v={slotLabel(u)} /><Row k="WhatsApp number" v={u.whatsapp_no} />
        </dl>
        {u.address && <p className="mt-4 text-sm text-slate-600"><b>Address:</b> {u.address}</p>}
        {u.notes && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>Staff notes:</b> {u.notes}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center justify-between"><h2 className="font-bold">Attendance</h2><span className={`text-2xl font-extrabold ${a.percent === null ? "text-slate-400" : a.percent >= 75 ? "text-emerald-600" : "text-red-600"}`}>{pct(a.percent)}</span></div>
          <p className="text-xs text-slate-500">{a.present} of {a.total} classes attended</p>
          <ul className="mt-4 space-y-2">{a.bySubject.map((s: any) => (<li key={s.subject} className="flex items-center gap-3 text-sm"><span className="w-28 truncate font-semibold">{s.subject}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={s.percent >= 75 ? "h-full bg-emerald-500" : "h-full bg-red-400"} style={{ width: `${s.percent}%` }} /></div><span className="w-10 text-right text-xs font-bold">{s.percent}%</span></li>))}</ul>
          {a.recent.length > 0 && <><h3 className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-slate-400">Recent classes</h3><ul className="space-y-1 text-sm">{a.recent.map((r: any, i: number) => <li key={i} className="flex justify-between"><span>{r.subject ?? "Class"} · {r.date ? fmtDate(r.date) : ""}</span><span className={`chip ${r.status === "Present" ? "bg-emerald-100 text-emerald-700" : r.status === "Absent" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>{r.status}</span></li>)}</ul></>}
        </section>

        <section className="card">
          <h2 className="font-bold">Exams</h2>
          {!d.exams.length ? <p className="mt-3 text-sm text-slate-500">No exam results yet.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">{d.exams.map((e: any) => (
              <li key={e.module} className="flex items-center justify-between gap-3 py-2.5 text-sm"><div className="min-w-0"><div className="truncate font-semibold">{e.name}</div><div className="text-xs text-slate-500">{fmtDate(e.date)} · {e.correct} ✓ {e.wrong} ✗ · {e.published ? "published" : "not published"}</div></div>
                <div className="flex shrink-0 items-center gap-3"><div className="text-right"><div className="font-extrabold text-brand-700">{e.marks ?? e.correct}{e.maxMarks ? <span className="text-xs font-normal text-slate-400"> /{e.maxMarks}</span> : null}</div>{e.rank && <div className="text-[11px] text-slate-500">rank {e.rank}</div>}</div>
                  <Link href={`/admin/exams/${e.module}/review/${encodeURIComponent(u.std_id ?? u.email_id)}`} className="btn-ghost !px-3 !py-1.5">Review</Link></div></li>))}</ul>)}
        </section>

        <section className="card">
          <h2 className="font-bold">Homework</h2>
          {!d.tasks.length ? <p className="mt-3 text-sm text-slate-500">No tasks assigned.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">{d.tasks.slice(0, 12).map((t: any) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{t.title}{t.due && <span className="text-xs text-slate-400"> · due {fmtDate(t.due)}</span>}</span>
                {t.graded ? <span className="chip bg-emerald-100 text-emerald-700">{t.marks ?? "—"}{t.totalMarks ? `/${t.totalMarks}` : ""}</span> : t.submitted ? <span className="chip bg-sky-100 text-sky-700">Submitted</span> : <span className="chip bg-amber-100 text-amber-700">Not done</span>}</li>))}</ul>)}
        </section>

        <section className="card">
          <h2 className="font-bold">Recent sign-ins</h2>
          {!d.logins.length ? <p className="mt-3 text-sm text-slate-500">None recorded.</p> : <ul className="mt-3 space-y-1.5 text-sm">{d.logins.map((l: any, i: number) => <li key={i} className="flex justify-between"><span className="text-xs text-slate-500">{fmtDate(l.created_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {l.ip ?? "—"}</span><span className={`chip ${l.success ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{l.success ? "Signed in" : l.reason}</span></li>)}</ul>}
        </section>
      </div>
    </>
  );
}

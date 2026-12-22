"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, csvToUsers, downloadCsv, fmtDate, USER_CSV_TEMPLATE, useApi } from "@/lib/client";
import Link from "next/link";
import NameInput from "@/components/NameInput";
import PasswordInput from "@/components/PasswordInput";
import StudyModeFields from "@/components/StudyModeFields";
import TimeSlotFields from "@/components/TimeSlotFields";
import ContactFields from "@/components/ContactFields";
import PhotoField from "@/components/PhotoField";
import { toSlotValue } from "@/lib/timeslot";
import { useStructure } from "@/lib/useStructure";
import { BatchSelect, Empty, F, Loading, Modal, Notice, PageHead, ProgrammeSelect, Table, Th, useToast } from "@/components/admin/ui";

type U = { user_id: number; name: string; email_id: string; std_id: string; mobile: string; dob: string | null; class_name: string; school_name: string; school_id: string | null; school_venue: string | null; user_role: string; active_status: boolean; programme_id: number | null; batch_id: number | null; whatsapp_no?: string | null; photo_at?: string | null; photo?: string | null; study_mode?: string | null; study_place?: string | null; pref_days?: number[] | null; pref_slot?: string | null; pref_from?: string | null; pref_to?: string | null; roles?: string[]; guardian_name?: string | null; guardian_mobile?: string | null; address?: string | null; notes?: string | null; last_login_at?: string | null; created_at?: string; password?: string };

const ROLE_NAME: Record<string, string> = { student: "Student", faculty: "Faculty", admin: "Admin", fsadmin: "Finance admin", staff: "Office staff" };
const ROLE_OPTIONS: [string, string][] = [["student", "Student"], ["faculty", "Faculty"], ["admin", "Admin"], ["fsadmin", "Finance admin"], ["staff", "Office staff (enquiries, students, fee collection)"]];

function Users() {
  const sp = useSearchParams();
  const [q, setQ] = useState(""); const [role, setRole] = useState(""); const [prog, setProg] = useState(sp.get("programme_id") ?? ""); const [bat, setBat] = useState(sp.get("batch_id") ?? "");
  const url = useMemo(() => `/api/admin/users?${new URLSearchParams({ ...(q && { q }), ...(role && { role }), ...(prog && { programme_id: prog }), ...(bat && { batch_id: bat }) })}`, [q, role, prog, bat]);
  const { data, loading, reload } = useApi<{ users: U[] }>(url);
  const st = useStructure(); const progs = st.programmes;
  const pname = (id: number | null) => st.programmeName(id) || "—";
  const [edit, setEdit] = useState<Partial<U> | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bulk, setBulk] = useState("");
  const [importing, setImporting] = useState(false);
  const { toast, show } = useToast();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/users", edit!.user_id ? "PUT" : "POST", edit);
    if (!r.success) return show("error", r.message ?? "Failed");
    setEdit(null); show("ok", "Saved"); reload();
  }
  async function del(u: U) {
    if (!confirm(`Delete ${u.name}? Their exam submissions stay, but they can no longer log in.`)) return;
    const r = await api(`/api/admin/users?id=${u.user_id}`, "DELETE");
    r.success ? (show("ok", "Deleted"), reload()) : show("error", r.message ?? "Failed");
  }
  async function applyBulk() {
    if (!sel.size || bulk === "") return;
    const r = await api<{ updated: number }>("/api/admin/users", "PUT", { user_ids: [...sel], ...(bulk.startsWith("b") ? { batch_id: bulk === "b-none" ? null : Number(bulk.slice(1)) } : { programme_id: bulk === "none" ? null : Number(bulk) }) });
    if (r.success) { show("ok", `${r.updated} student(s) updated`); setSel(new Set()); setBulk(""); reload(); } else show("error", r.message ?? "Failed");
  }
  const users = data?.users ?? [];
  const allOn = users.length > 0 && users.every((u) => sel.has(u.user_id));

  return (
    <>
      <PageHead title="Users" sub="Students, faculty and admins. Assign each student to a programme.">
        <button className="btn-ghost" disabled={!users.length} onClick={() => downloadCsv("users.csv", [["Student ID", "Name", "Email", "Mobile", "Class", "School", "Role", "Programme", "Active", "Last login"], ...users.map((u) => [u.std_id, u.name, u.email_id, u.mobile, u.class_name, u.school_name, u.user_role, pname(u.programme_id), u.active_status ? "yes" : "no", u.last_login_at ?? ""])])}>Export CSV</button>
        <button className="btn-ghost" onClick={() => setImporting(true)}>Import CSV</button>
        <button className="btn-primary" onClick={() => setEdit({ user_role: "student", roles: ["student"], active_status: true })}>+ Add user</button>
      </PageHead>
      <div className="mb-4 grid gap-3 sm:grid-cols-5">
        <input placeholder="Search name, email, ID, mobile…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:col-span-2" />
        <select value={role} onChange={(e) => setRole(e.target.value)}><option value="">All roles</option><option value="student">Student</option><option value="faculty">Faculty</option><option value="admin">Admin</option><option value="fsadmin">Finance admin</option><option value="staff">Office staff</option></select>
        <select value={prog} onChange={(e) => setProg(e.target.value)}><option value="">All programmes</option><option value="none">No programme</option>{progs.map((p) => <option key={p.programme_id} value={p.programme_id}>{p.name}</option>)}</select>
        <BatchSelect batches={st.batches} programmeId={prog} value={bat} allLabel="All batches" onChange={setBat} />
      </div>
      {toast && <div className="mb-4"><Notice kind={toast.kind}>{toast.text}</Notice></div>}

      {sel.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 p-3 text-sm">
          <b>{sel.size} selected</b>
          <select value={bulk} onChange={(e) => setBulk(e.target.value)} className="!w-auto"><option value="">Move to…</option><optgroup label="Batch">{st.batches.filter((b) => b.active).map((b) => <option key={b.batch_id} value={`b${b.batch_id}`}>{b.name}</option>)}<option value="b-none">No batch</option></optgroup><optgroup label="Programme"><option value="none">Remove programme</option>{progs.map((p) => <option key={p.programme_id} value={p.programme_id}>{p.name}</option>)}</optgroup></select>
          <button className="btn-primary !py-2" onClick={applyBulk} disabled={bulk === ""}>Apply</button>
          <button className="btn-ghost !py-2" onClick={() => setSel(new Set())}>Clear</button>
        </div>
      )}

      {loading ? <Loading /> : !users.length ? <Empty>No users match.</Empty> : (
        <Table>
          <thead className="border-b border-slate-100"><tr><Th><input type="checkbox" className="!h-4 !w-4 !p-0" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(users.map((u) => u.user_id)))} aria-label="Select all" /></Th><Th>Name</Th><Th>Student ID</Th><Th>Class</Th><Th>Programme / batch</Th><Th>Role</Th><Th>Last login</Th><Th /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.user_id} className={u.active_status ? "" : "opacity-50"}>
                <td className="px-4 py-3"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={sel.has(u.user_id)} onChange={() => { const n = new Set(sel); n.has(u.user_id) ? n.delete(u.user_id) : n.add(u.user_id); setSel(n); }} /></td>
                <td className="px-4 py-3"><Link href={`/admin/users/${u.user_id}`} className="font-semibold text-brand-700 hover:underline">{u.name}</Link><div className="text-xs text-slate-500">{u.email_id} · {u.mobile}</div></td>
                <td className="px-4 py-3 font-mono text-xs">{u.std_id}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{u.class_name}</td>
                <td className="px-4 py-3">{u.programme_id ? <span className="chip bg-brand-50 text-brand-700">{pname(u.programme_id)}</span> : <span className="chip bg-amber-100 text-amber-700">No programme</span>}{u.user_role === "student" && <div className="mt-1 text-xs text-slate-500">{u.batch_id ? st.batchName(u.batch_id) : "No batch"}</div>}</td>
                <td className="px-4 py-3"><div className="flex flex-wrap gap-1">{(u.roles?.length ? u.roles : [u.user_role]).map((r) => <span key={r} className={`chip ${r === u.user_role ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700"}`} title={r === u.user_role ? "Default role at login" : "Can switch to this role"}>{ROLE_NAME[r] ?? r}</span>)}</div>{!u.active_status && <div className="mt-1 text-xs text-red-500">inactive</div>}</td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{u.last_login_at ? fmtDate(u.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost !px-3 !py-1.5" onClick={() => setEdit({ ...u, roles: u.roles?.length ? u.roles : [u.user_role] })}>Edit</button> <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => del(u)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <p className="mt-2 text-xs text-slate-400">Showing up to 1000 users.</p>

      {importing && <ImportUsers programmes={progs} onClose={() => { setImporting(false); reload(); }} />}
      {edit && (
        <Modal wide title={edit.user_id ? "Edit user" : "Add user"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <F label="Full name" hint="Saved in CAPITAL letters"><NameInput required value={edit.name ?? ""} onChange={(v) => setEdit({ ...edit, name: v })} /></F>
            <F label="Student / staff ID" hint={edit.user_id ? undefined : "Leave blank to generate (UNIC26…)"}><input value={edit.std_id ?? ""} onChange={(e) => setEdit({ ...edit, std_id: e.target.value })} /></F>
            <F label="Email"><input required type="email" value={edit.email_id ?? ""} onChange={(e) => setEdit({ ...edit, email_id: e.target.value })} /></F>
            <F label="Mobile"><input required value={edit.mobile ?? ""} onChange={(e) => setEdit({ ...edit, mobile: e.target.value })} /></F>
            <F label="Class"><input required value={edit.class_name ?? ""} onChange={(e) => setEdit({ ...edit, class_name: e.target.value })} /></F>
            <F label="School / college"><input required value={edit.school_name ?? ""} onChange={(e) => setEdit({ ...edit, school_name: e.target.value })} /></F>
            <F label="Programme"><ProgrammeSelect allLabel="— none —" programmes={progs} value={edit.programme_id} onChange={(v) => setEdit({ ...edit, programme_id: v ? Number(v) : null })} /></F>
            <F label="Batch" hint="Choosing a batch also sets the programme"><BatchSelect allLabel="— none —" batches={st.batches} programmeId={edit.programme_id} value={edit.batch_id} onChange={(v) => setEdit({ ...edit, batch_id: v ? Number(v) : null })} /></F>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><StudyModeFields required={false} idPrefix="usr" value={{ study_mode: edit.study_mode ?? "", study_place: edit.study_place ?? "", home_address: edit.address ?? "" }} onChange={(p) => setEdit({ ...edit, ...(p.study_mode !== undefined && { study_mode: p.study_mode }), ...(p.study_place !== undefined && { study_place: p.study_place }), ...(p.home_address !== undefined && { address: p.home_address }) })} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><TimeSlotFields required={false} idPrefix="usr-ts" value={toSlotValue(edit)} onChange={(p) => setEdit({ ...edit, ...p })} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2">
              <label>Roles — tick every role this person may use</label>
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-2">{ROLE_OPTIONS.map(([r, l]) => { const cur = edit.roles ?? [edit.user_role ?? "student"]; return (
                <label key={r} className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !font-medium !text-slate-700"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={cur.includes(r)} onChange={(e) => { const next = e.target.checked ? [...cur, r] : cur.filter((x) => x !== r); setEdit({ ...edit, roles: next, user_role: next.includes(edit.user_role ?? "") ? edit.user_role : next[0] }); }} />{l}</label>); })}</div>
              <div className="mt-3 max-w-xs"><label htmlFor="dr">Default role at login</label><select id="dr" value={edit.user_role ?? "student"} onChange={(e) => setEdit({ ...edit, user_role: e.target.value })}>{(edit.roles ?? [edit.user_role ?? "student"]).map((r) => <option key={r} value={r}>{ROLE_NAME[r]}</option>)}</select></div>
              <p className="mt-2 text-xs text-slate-500">People with more than one role get a role switcher after login. <b>Finance admin</b> sees all fee details and reports; <b>Office staff</b> can register students, edit and deactivate them and collect fees, but cannot delete anything or see totals, plans or reports.</p>
            </div>
            <F label="Date of birth"><input type="date" value={edit.dob ?? ""} onChange={(e) => setEdit({ ...edit, dob: e.target.value })} /></F>
            <F label={edit.user_id ? "New password" : "Password"} hint={edit.user_id ? "Leave blank to keep the current one" : undefined}><PasswordInput minLength={6} required={!edit.user_id} value={edit.password ?? ""} onChange={(e) => setEdit({ ...edit, password: e.target.value })} autoComplete="new-password" /></F>
            <F label="Guardian name"><NameInput value={edit.guardian_name ?? ""} onChange={(v) => setEdit({ ...edit, guardian_name: v })} /></F>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><ContactFields idPrefix="usr-ct" mobile={edit.mobile ?? ""} parentMobile={edit.guardian_mobile ?? ""} whatsapp={edit.whatsapp_no ?? ""} onChange={(p) => setEdit((e) => ({ ...e!, ...(p.parent_mobile !== undefined && { guardian_mobile: p.parent_mobile }), ...(p.whatsapp_no !== undefined && { whatsapp_no: p.whatsapp_no }) }))} /></div>
            <div className="rounded-xl bg-slate-50 p-4 sm:col-span-2"><PhotoField idPrefix="usr-ph" current={edit.user_id && edit.photo_at ? `/api/photo/user/${edit.user_id}?v=${encodeURIComponent(edit.photo_at)}` : null} value={edit.photo} onChange={(v) => setEdit((e) => ({ ...e!, photo: v }))} /></div>
            <div className="sm:col-span-2"><F label="Staff notes" hint="Never shown to the student"><textarea rows={2} value={edit.notes ?? ""} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></F></div>
            <label className="flex items-center gap-2 !normal-case !tracking-normal !text-sm !text-slate-700 sm:col-span-2"><input type="checkbox" className="!h-4 !w-4 !p-0" checked={edit.active_status ?? true} onChange={(e) => setEdit({ ...edit, active_status: e.target.checked })} /> Account active (can log in)</label>
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button><button className="btn-primary">Save</button></div>
          </form>
        </Modal>
      )}
    </>
  );
}
function ImportUsers({ programmes, onClose }: { programmes: any[]; onClose: () => void }) {
  const [text, setText] = useState(""); const [prog, setProg] = useState("");
  const [busy, setBusy] = useState(false); const [res, setRes] = useState<any>(null); const [err, setErr] = useState("");
  const parsed = useMemo(() => csvToUsers(text), [text]);

  async function run() {
    setBusy(true); setErr("");
    const r = await api<any>("/api/admin/users/import", "POST", { rows: parsed.users, defaultProgramme: prog ? Number(prog) : null });
    setBusy(false);
    r.success ? setRes(r) : setErr(r.message ?? "Import failed");
  }
  return (
    <Modal wide title="Import users from CSV" onClose={onClose}>
      {res ? (
        <div className="space-y-4">
          <Notice kind="ok">{res.created} user(s) created{res.skipped.length ? `, ${res.skipped.length} skipped` : ""}.</Notice>
          {res.credentials.length > 0 && (
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
              <b>Passwords were generated for {res.credentials.length} account(s).</b> They are shown only now and can&apos;t be looked up later — download the list and hand them out.
              <div className="mt-3"><button className="btn-primary" onClick={() => downloadCsv("new-user-credentials.csv", [["Name", "Email", "Student ID", "Password"], ...res.credentials.map((c: any) => [c.name, c.email, c.student_id, c.password])])}>Download credentials CSV</button></div>
            </div>
          )}
          {res.skipped.length > 0 && <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-slate-600">{res.skipped.map((s: any, i: number) => <li key={i}>Row {s.row} ({s.name}): {s.reason}</li>)}</ul>}
          <div className="flex justify-end"><button className="btn-primary" onClick={onClose}>Done</button></div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Columns: <b>name, email</b> (required), mobile, class, school, dob, student id, programme, batch, guardian name, guardian mobile, password, role. Blank student ID or password → generated. Programme and batch can be a code or a name; a batch also sets the programme; if both are blank the programme is worked out from the class.</p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-ghost cursor-pointer !normal-case !tracking-normal !text-sm !font-semibold !text-slate-700">Choose CSV file<input type="file" accept=".csv,.txt" className="hidden" onChange={(e) => e.target.files?.[0]?.text().then(setText)} /></label>
            <button className="btn-ghost" onClick={() => downloadCsv("users-template.csv", USER_CSV_TEMPLATE.trim().split("\n").map((l) => l.split(",")))}>Download template</button>
            <div className="w-56"><select value={prog} onChange={(e) => setProg(e.target.value)}><option value="">Programme: auto</option>{programmes.map((p) => <option key={p.programme_id} value={p.programme_id}>{p.name}</option>)}</select></div>
          </div>
          <textarea rows={7} className="font-mono" placeholder="…or paste the spreadsheet here (first row = headers)" value={text} onChange={(e) => setText(e.target.value)} />
          {text && <p className="text-sm"><b>{parsed.users.length}</b> row(s) read{parsed.unknown.length > 0 && <span className="text-amber-600"> · ignoring unknown columns: {parsed.unknown.join(", ")}</span>}</p>}
          {err && <Notice kind="error">{err}</Notice>}
          <div className="flex justify-end gap-3"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !parsed.users.length} onClick={run}>{busy ? "Importing…" : `Import ${parsed.users.length || ""} user(s)`}</button></div>
        </div>
      )}
    </Modal>
  );
}

export default function Page() { return <Suspense fallback={<Loading />}><Users /></Suspense>; }

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { hashPassword, randomPassword } from "@/lib/password";
import { programmeCodeFor } from "@/lib/programme";
import { audit } from "@/lib/audit";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

type In = { name?: string; email_id?: string; mobile?: string; class_name?: string; school_name?: string; dob?: string; std_id?: string; programme?: string; batch?: string; guardian_name?: string; guardian_mobile?: string; password?: string; user_role?: string };

const isoDate = (s?: string) => {
  if (!s?.trim()) return null;
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : undefined;
};

/** Bulk-create accounts from a spreadsheet. Blank passwords are generated and returned ONCE so you can hand them out. */
export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const { rows, defaultProgramme } = (await req.json().catch(() => ({}))) as { rows?: In[]; defaultProgramme?: number | null };
  if (!Array.isArray(rows) || !rows.length) return fail("No rows to import");
  if (rows.length > 500) return fail("Import at most 500 rows at a time");

  const progs = (await hasura<{ programmes: { programme_id: number; code: string; name: string }[] }>(`{ programmes{ programme_id code name } }`)).programmes;
  const byCode = new Map(progs.flatMap((p) => [[p.code.toLowerCase(), p.programme_id], [p.name.toLowerCase(), p.programme_id]] as const));

  const batches = (await hasura<{ batches: { batch_id: number; code: string; name: string }[] }>(`{ batches{ batch_id code name } }`)).batches;
  const byBatch = new Map(batches.flatMap((b) => [[b.code.toLowerCase(), b.batch_id], [b.name.toLowerCase(), b.batch_id]] as const));

  const emails = rows.map((r) => String(r.email_id ?? "").trim().toLowerCase()).filter(Boolean);
  const stdIds = rows.map((r) => String(r.std_id ?? "").trim()).filter(Boolean);
  const existing = (await hasura<{ user_student: { email_id: string; std_id: string | null }[] }>(
    `query($e:[String!],$s:[String!]){ user_student(where:{_or:[{email_id:{_in:$e}},{std_id:{_in:$s}}]}){ email_id std_id } }`, { e: emails, s: stdIds })).user_student;
  const haveEmail = new Set(existing.map((x) => x.email_id.toLowerCase())), haveStd = new Set(existing.map((x) => x.std_id).filter(Boolean));

  const skipped: { row: number; name: string; reason: string }[] = [];
  const objects: Record<string, unknown>[] = [], plain: string[] = [];
  const seenEmail = new Set<string>(), seenStd = new Set<string>();

  rows.forEach((r, i) => {
    const n = i + 1, name = String(r.name ?? "").trim(), email = String(r.email_id ?? "").trim().toLowerCase();
    const why = (reason: string) => skipped.push({ row: n, name: name || email || "(blank)", reason });
    if (!name || !email) return why("name and email are required");
    if (!/^\S+@\S+\.\S+$/.test(email)) return why("invalid email");
    const role = (r.user_role ?? "student").toString().trim().toLowerCase() || "student";
    if (!["student", "faculty", "admin"].includes(role)) return why("role must be student, faculty or admin");
    const std = String(r.std_id ?? "").trim();
    if (haveEmail.has(email) || seenEmail.has(email)) return why("email already exists");
    if (std && (haveStd.has(std) || seenStd.has(std))) return why("student ID already exists");
    const dob = isoDate(r.dob); if (dob === undefined) return why("date of birth must be DD/MM/YYYY or YYYY-MM-DD");
    if (r.password && r.password.length < 6) return why("password must be at least 6 characters");

    let programme_id: number | null = defaultProgramme ?? null;
    if (r.programme?.trim()) { const p = byCode.get(r.programme.trim().toLowerCase()); if (!p) return why(`unknown programme “${r.programme}”`); programme_id = p; }
    else if (!programme_id && r.class_name) { const code = programmeCodeFor(r.class_name); if (code) programme_id = byCode.get(code.toLowerCase()) ?? null; }

    let batch_id: number | null = null;
    if (r.batch?.trim()) { const b = byBatch.get(r.batch.trim().toLowerCase()); if (!b) return why(`unknown batch “${r.batch}”`); batch_id = b; }

    const pw = r.password?.trim() || randomPassword();
    seenEmail.add(email); if (std) seenStd.add(std);
    const o: Record<string, unknown> = {
      name, email_id: email, mobile: r.mobile?.trim() || null, class_name: r.class_name?.trim() || null, school_name: r.school_name?.trim() || null,
      dob, guardian_name: r.guardian_name?.trim() || null, guardian_mobile: r.guardian_mobile?.trim() || null,
      programme_id: role === "student" ? programme_id : null, batch_id: role === "student" ? batch_id : null, user_role: role, active_status: true, password: hashPassword(pw),
    };
    if (std) o.std_id = std;
    objects.push(o); plain.push(r.password?.trim() ? "" : pw);   // remember only the generated ones
  });

  const credentials: { name: string; email: string; student_id: string; password: string }[] = [];
  if (objects.length) {
    const d = await hasura<{ insert_user_student: { returning: { name: string; email_id: string; std_id: string }[] } }>(
      `mutation($o:[user_student_insert_input!]!){ insert_user_student(objects:$o){ returning{ name email_id std_id } } }`, { o: objects });
    d.insert_user_student.returning.forEach((u, i) => { if (plain[i]) credentials.push({ name: u.name, email: u.email_id, student_id: u.std_id, password: plain[i] }); });
  }
  await audit(g.user, "user.import", "user", undefined, { created: objects.length, skipped: skipped.length });
  return ok({ created: objects.length, skipped, credentials });
});

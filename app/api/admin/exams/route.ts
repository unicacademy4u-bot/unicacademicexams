import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { pick } from "@/lib/admin";
import { audit } from "@/lib/audit";
import { hasPaper, listExams } from "@/lib/exams";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = () => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const exams = await listExams();
  const [keys, results, subs] = await Promise.all([
    hasura<{ answer_keys: any[] }>(`{ answer_keys{ exam_module published uploaded_at processed_at processed_count } }`),
    hasura<{ exam_results: { exam_module: string }[] }>(`{ exam_results{ exam_module } }`),
    hasura<{ uniqdata: { exam_module: string }[] }>(`{ uniqdata{ exam_module } }`),
  ]);
  const count = (rows: { exam_module: string }[], m: string) => rows.filter((r) => r.exam_module === m).length;
  const papers = await Promise.all(exams.map((e) => hasPaper(e.exam_module)));
  return ok({
    exams: exams.map((e, i) => ({
      ...e, hasPaper: papers[i],
      key: keys.answer_keys.find((k) => k.exam_module === e.exam_module) ?? null,
      submissions: count(subs.uniqdata, e.exam_module), results: count(results.exam_results, e.exam_module),
    })),
  });
});

const FIELDS = ["exam_name", "programme_id", "batch_id", "shuffle_questions", "active", "duration_sec", "total_questions", "start_time", "password", "instructions"];

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  const module = String(b.exam_module ?? "").trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
  if (!module || !b.exam_name?.trim()) return fail("Exam code and name are required");
  const o = { ...pick(b, FIELDS), exam_module: module } as Record<string, any>;
  if (typeof o.instructions === "string") o.instructions = o.instructions.split("\n").map((s: string) => s.trim()).filter(Boolean);
  try { await hasura(`mutation($o:exams_insert_input!){ insert_exams_one(object:$o){ exam_module } }`, { o }); }
  catch (e: any) { return fail(/unique|duplicate/i.test(e.message) ? "An exam with this code already exists" : e.message); }
  await audit(g.user, "exam.create", "exam", module, { name: o.exam_name });
  return ok({ exam_module: module, hasPaper: false });
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (!b.exam_module) return fail("exam_module is required");
  const set = pick(b, FIELDS) as Record<string, any>;
  if (typeof set.instructions === "string") set.instructions = set.instructions.split("\n").map((s: string) => s.trim()).filter(Boolean);
  await hasura(`mutation($m:String!,$s:exams_set_input!){ update_exams_by_pk(pk_columns:{exam_module:$m}, _set:$s){ exam_module } }`, { m: b.exam_module, s: set });
  await audit(g.user, set.active === true ? "exam.open" : set.active === false ? "exam.close" : "exam.update", "exam", b.exam_module, { fields: Object.keys(set) });
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const m = new URL(req.url).searchParams.get("module");
  if (!m) return fail("module is required");
  await hasura(`mutation($m:String!){ delete_exams_by_pk(exam_module:$m){ exam_module } }`, { m }); // key + results cascade; raw submissions in uniqdata are kept
  await audit(g.user, "exam.delete", "exam", m);
  return ok();
});

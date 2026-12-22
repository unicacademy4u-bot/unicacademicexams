import { audit } from "@/lib/audit";
import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { getExam, paperRows, loadPaper } from "@/lib/exams";
import { processExam } from "@/lib/process";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Current paper for the editor. `legacy: true` = still only on disk (run `npm run setup` to import it). */
export const GET = (_: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const exam = await getExam(params.module);
  if (!exam) return fail("Exam not found", 404);
  const rows = await paperRows(params.module);
  if (rows.length) return ok({ exam: { name: exam.exam_name, active: exam.active }, legacy: false, questions: rows });
  const old = await loadPaper(params.module);
  return ok({ exam: { name: exam.exam_name, active: exam.active }, legacy: !!old, questions: (old ?? []).map((q, i) => ({ q_no: i + 1, type: q.type, section: q.section, options: q.options, image_id: null })) });
});

const TYPES = ["MCQ", "MSQ", "NAT"];

/** Replace the whole paper: body = { questions: [{ type, section, options, image_id|null }] } in question order. */
export const PUT = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const exam = await getExam(params.module);
  if (!exam) return fail("Exam not found", 404);
  const { questions } = await req.json().catch(() => ({}));
  if (!Array.isArray(questions) || !questions.length) return fail("Add at least one question");
  if (questions.length > 300) return fail("A paper can have at most 300 questions");

  const rows: any[] = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (!TYPES.includes(q.type)) return fail(`Question ${i + 1}: type must be MCQ, MSQ or NAT`);
    const section = String(q.section ?? "").trim().slice(0, 80) || "General";
    let options: string[] = [];
    if (q.type !== "NAT") {
      options = (Array.isArray(q.options) ? q.options : []).map((o: unknown) => String(o).trim()).filter(Boolean);
      if (options.length < 2 || options.length > 8 || new Set(options).size !== options.length) return fail(`Question ${i + 1}: give 2–8 different options`);
    }
    rows.push({ exam_module: params.module, q_no: i + 1, type: q.type, section, options, image_id: q.image_id ? Number(q.image_id) : null });
  }

  // every referenced image must belong to this exam
  const ids = [...new Set(rows.map((r) => r.image_id).filter(Boolean))];
  if (ids.length) {
    const have = await hasura<{ exam_images: { image_id: number }[] }>(`query($m:String!,$i:[Int!]){ exam_images(where:{exam_module:{_eq:$m}, image_id:{_in:$i}}){ image_id } }`, { m: params.module, i: ids });
    if (have.exam_images.length !== ids.length) return fail("Some images are missing on the server. Please upload them again.");
  }
  const missingImg = rows.filter((r) => !r.image_id).map((r) => r.q_no);

  await hasura(`mutation($m:String!){ delete_exam_questions(where:{exam_module:{_eq:$m}}){ affected_rows } }`, { m: params.module });
  await hasura(`mutation($o:[exam_questions_insert_input!]!){ insert_exam_questions(objects:$o){ affected_rows } }`, { o: rows });
  await hasura(`mutation($m:String!,$u:[Int!]){ delete_exam_images(where:{exam_module:{_eq:$m}, image_id:{_nin:$u}}){ affected_rows } }`, { m: params.module, u: ids.length ? ids : [0] }); // drop images no question uses any more
  await hasura(`mutation($m:String!,$n:Int!){ update_exams_by_pk(pk_columns:{exam_module:$m}, _set:{total_questions:$n}){ exam_module } }`, { m: params.module, n: rows.length });

  // If a key already exists and still fits, refresh the results straight away.
  let note = "";
  const k = await hasura<{ answer_keys_by_pk: { answers: string[] } | null }>(`query($m:String!){ answer_keys_by_pk(exam_module:$m){ answers } }`, { m: params.module });
  if (k.answer_keys_by_pk) {
    if (k.answer_keys_by_pk.answers.length === rows.length) { const r = await processExam(params.module); note = ` Results re-processed (${r.processed}).`; }
    else note = ` The saved answer key has ${k.answer_keys_by_pk.answers.length} answers but the paper now has ${rows.length} questions — upload the key again.`;
  }
  await audit(g.user, "exam.paper_save", "exam", params.module, { questions: rows.length });
  return ok({ saved: rows.length, withoutImage: missingImg, message: `Paper saved: ${rows.length} questions.${missingImg.length ? ` ${missingImg.length} have no image.` : ""}${note}` });
});

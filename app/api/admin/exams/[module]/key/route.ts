import { audit } from "@/lib/audit";
import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { getExam, loadPaper } from "@/lib/exams";
import { parseKey } from "@/lib/keyparse";
import { processExam } from "@/lib/process";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** GET: current key (admin/faculty).  POST: upload/replace key → results are computed immediately.  PUT: publish toggle or re-process. */
export const GET = (_: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const d = await hasura<{ answer_keys_by_pk: any }>(`query($m:String!){ answer_keys_by_pk(exam_module:$m){ answers marking published release_at uploaded_by uploaded_at processed_at processed_count } }`, { m: params.module });
  const paper = await loadPaper(params.module);
  return ok({ key: d.answer_keys_by_pk, questions: paper?.length ?? null, types: paper?.map((q) => q.type) ?? [] });
});

export const POST = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const exam = await getExam(params.module);
  if (!exam) return fail("Exam not found", 404);
  const paper = await loadPaper(exam.exam_module);
  if (!paper) return fail("This exam has no question paper files yet, so the key can't be checked against it.");

  const b = await req.json().catch(() => ({}));
  const answers = Array.isArray(b.answers) ? b.answers.map((x: unknown) => String(x).trim()) : parseKey(String(b.text ?? ""));
  if (answers.length !== paper.length) return fail(`The key has ${answers.length} answers but the paper has ${paper.length} questions.`);
  const empty = answers.map((a: string, i: number) => (a ? 0 : i + 1)).filter(Boolean);
  if (empty.length) return fail(`Missing answer for question ${empty.slice(0, 8).join(", ")}${empty.length > 8 ? "…" : ""}`);
  const badMcq = answers.map((a: string, i: number) => (paper[i].type === "MCQ" && !/OR/.test(a) && !paper[i].options.includes(a) ? i + 1 : 0)).filter(Boolean);
  if (badMcq.length) return fail(`Question ${badMcq.slice(0, 8).join(", ")} is multiple-choice but the answer isn't one of its options (${paper[badMcq[0] - 1].options.join(", ")}).`);

  const marking = b.marking === null ? null : { correct: Number(b.marking?.correct ?? 4), wrong: Number(b.marking?.wrong ?? -1), unattempted: Number(b.marking?.unattempted ?? 0) };
  await hasura(
    `mutation($o:answer_keys_insert_input!){ insert_answer_keys_one(object:$o, on_conflict:{constraint:answer_keys_pkey, update_columns:[answers,marking,published,release_at,uploaded_by,uploaded_at]}){ exam_module } }`,
    { o: { exam_module: exam.exam_module, answers, marking, published: !!b.published, release_at: b.published && b.releaseAt ? new Date(b.releaseAt).toISOString() : null, uploaded_by: g.user.name, uploaded_at: new Date().toISOString() } });
  if (b.closeExam) await hasura(`mutation($m:String!){ update_exams_by_pk(pk_columns:{exam_module:$m}, _set:{active:false}){ exam_module } }`, { m: exam.exam_module });

  const r = await processExam(exam.exam_module);   // ← the automatic step: every submission is scored into exam_results
  await audit(g.user, "exam.key_upload", "exam", exam.exam_module, { answers: answers.length, processed: r.processed, published: !!b.published, closed: !!b.closeExam });
  return ok({ processed: r.processed, message: `Key saved. ${r.processed} student result${r.processed === 1 ? "" : "s"} processed.` });
});

export const PUT = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (b.reprocess) { const r = await processExam(params.module); await audit(g.user, "exam.reprocess", "exam", params.module, { processed: r.processed }); return r.missing ? fail(r.missing) : ok({ processed: r.processed }); }
  if ("releaseAt" in b && typeof b.published !== "boolean") {   // change only the release moment
    await hasura(`mutation($m:String!,$r:timestamptz){ update_answer_keys_by_pk(pk_columns:{exam_module:$m}, _set:{release_at:$r}){ exam_module } }`, { m: params.module, r: b.releaseAt ? new Date(b.releaseAt).toISOString() : null });
    await audit(g.user, "results.schedule", "exam", params.module, { releaseAt: b.releaseAt ?? null });
    return ok();
  }
  if (typeof b.published === "boolean") {
    if (b.published) await hasura(`mutation($m:String!){ update_exams_by_pk(pk_columns:{exam_module:$m}, _set:{active:false}){ exam_module } }`, { m: params.module }); // results can't be shown while the exam is open
    await hasura(`mutation($m:String!,$p:Boolean!){ update_answer_keys_by_pk(pk_columns:{exam_module:$m}, _set:{published:$p}){ exam_module } }`, { m: params.module, p: b.published });
    if ("releaseAt" in b) await hasura(`mutation($m:String!,$r:timestamptz){ update_answer_keys_by_pk(pk_columns:{exam_module:$m}, _set:{release_at:$r}){ exam_module } }`, { m: params.module, r: b.releaseAt ? new Date(b.releaseAt).toISOString() : null });
    await audit(g.user, b.published ? "results.publish" : "results.hide", "exam", params.module);
    return ok();
  }
  return fail("Nothing to do");
});

import { hasura } from "@/lib/hasura";
import { listExamsForStudent } from "@/lib/exams";
import { examKey, submissionDates } from "@/lib/results";
import { buildReview } from "@/lib/review";
import { isReleased } from "@/lib/release";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Student results — read ONLY from exam_results (written when the admin uploads the key).
 * Visible when: key uploaded + marked "published" + exam closed. Otherwise the student sees "results pending".
 * GET /api/results            → list of my exams
 * GET /api/results?module=X   → full question-wise review for one exam
 */
export const GET = (req: Request) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const module = new URL(req.url).searchParams.get("module") ?? undefined;

  const subs = await submissionDates(user, module);
  const modules = [...new Set(subs.map((s) => s.exam_module))];
  if (!modules.length) return module ? fail("You have not submitted this exam", 404) : ok({ results: [] });

  const [exams, res, keys] = await Promise.all([
    listExamsForStudent(user),
    hasura<{ exam_results: any[] }>(`query($s:String!,$m:[String!]){ exam_results(where:{s_id:{_eq:$s}, exam_module:{_in:$m}}){ exam_module correct wrong skipped marks max_marks rank time_spent_sec } }`, { s: examKey(user), m: modules }),
    hasura<{ answer_keys: { exam_module: string; published: boolean; release_at: string | null }[] }>(`query($m:[String!]){ answer_keys(where:{exam_module:{_in:$m}}){ exam_module published release_at } }`, { m: modules }),
  ]);
  const examBy = new Map(exams.map((e) => [e.exam_module, e]));
  const published = new Set(keys.answer_keys.filter((k) => isReleased(k)).map((k) => k.exam_module));
  const releaseAt = new Map(keys.answer_keys.filter((k) => k.published && k.release_at).map((k) => [k.exam_module, k.release_at]));
  const resBy = new Map(res.exam_results.map((r) => [r.exam_module, r]));

  if (module) {
    const exam = examBy.get(module);
    if (!exam) return fail("Exam not found", 404);
    if (!resBy.get(module) || !published.has(module) || exam.active) return fail("Your result is not published yet", 403);
    const review = await buildReview(module, examKey(user));
    return review ? ok({ review }) : fail("Result not found", 404);
  }

  const results = [];
  for (const m of modules) {
    const exam = examBy.get(m);
    if (!exam) continue;
    const submittedAt = subs.find((s) => s.exam_module === m)!.timedate;
    const r = resBy.get(m);
    if (!(r && published.has(m) && !exam.active)) { results.push({ module: m, name: exam.exam_name, submittedAt, ready: false, releaseAt: !exam.active ? releaseAt.get(m) ?? null : null }); continue; }
    results.push({
      module: m, name: exam.exam_name, submittedAt, ready: true, correct: r.correct, wrong: r.wrong, skipped: r.skipped,
      marks: r.marks === null ? null : Number(r.marks), maxMarks: r.max_marks === null ? null : Number(r.max_marks), rank: r.rank, totalTimeSec: r.time_spent_sec ?? 0,
    });
  }
  return ok({ results });
});

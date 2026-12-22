import { getExam, loadPaper } from "@/lib/exams";
import { clearAttempt, getAttempt } from "@/lib/session";
import { examKey, hasSubmitted } from "@/lib/results";
import { processExam } from "@/lib/process";
import { hasura } from "@/lib/hasura";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;

  const exam = await getExam(params.module);
  const paper = exam && (await loadPaper(exam.exam_module));
  if (!exam || !paper) return fail("Exam not found", 404);

  const attempt = getAttempt(user.id, exam.exam_module);
  if (!attempt) return fail("No active attempt for this exam. Please start it again.", 403);

  const body = await req.json().catch(() => null);
  if (!body || typeof body.answers !== "object") return fail("Invalid submission");
  const { answers, visited = {}, timeSpent = {}, integrity } = body as {
    answers: Record<string, string>; visited: Record<string, boolean>; timeSpent: Record<string, number>; integrity?: { tabSwitches?: number; hiddenSec?: number };
  };
  const clamp = (v: unknown, max: number) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.round(Number(v)))) : 0);
  const flags = { tabSwitches: clamp(integrity?.tabSwitches, 999), hiddenSec: clamp(integrity?.hiddenSec, 86400) };

  // Rebuild responses server-side in the original format: value | "N" (seen, not answered) | "NV" (not visited)
  const responses: Record<string, string> = {};
  paper.forEach((q, i) => {
    const raw = String(answers[`q${i + 1}`] ?? "").trim().slice(0, 40);
    let value = "";
    if (q.type === "NAT") value = /^-?\d*\.?\d+$/.test(raw) ? raw : "";
    else if (q.type === "MSQ") value = raw.split(";").filter((o) => q.options.includes(o)).sort().join(";");
    else value = q.options.includes(raw) ? raw : "";
    responses[`q${i + 1}`] = value || (visited[i] ? "N" : "NV");
  });

  if (await hasSubmitted(user, exam.exam_module)) return fail("Already submitted", 409);

  const cleanTime: Record<string, number> = {};
  for (const [k, v] of Object.entries(timeSpent)) if (Number.isFinite(v) && v >= 0) cleanTime[k] = Math.round(v);

  // Raw submission row — same columns as the old app so older tools still read it.
  await hasura(
    `mutation($o: uniqdata_insert_input!){ insert_uniqdata_one(object:$o){ id } }`,
    { o: {
        name: user.name, email: examKey(user), s_id: examKey(user), exam_module: exam.exam_module,
        responses: JSON.stringify(responses), correct: JSON.stringify(cleanTime), integrity: flags,
        marks: new Date().toISOString() + new Date(attempt.startedAt).toISOString(),
    } });
  clearAttempt(exam.exam_module);

  // If the key is already uploaded (late submission), fold this student into exam_results straight away.
  await processExam(exam.exam_module).catch((e) => console.error("auto-process", e));
  return ok();
});

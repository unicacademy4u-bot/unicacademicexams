import crypto from "node:crypto";
import { canSeeExam, getExam, loadPaper } from "@/lib/exams";
import { getAttempt, setAttempt } from "@/lib/session";
import { hasSubmitted } from "@/lib/results";
import { questionOrder } from "@/lib/shuffle";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export const POST = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;

  const exam = await getExam(params.module);
  if (!exam || !canSeeExam(exam, user)) return fail("Exam not found", 404);
  if (!exam.active) return fail("This exam is closed", 403);
  const paper = await loadPaper(exam.exam_module);
  if (!paper) return fail("Question paper is missing. Please tell the academy.", 500);
  if (await hasSubmitted(user, exam.exam_module)) return fail("You have already submitted this exam", 409);

  // Resume: a valid attempt cookie means the password was already accepted and the clock is already running.
  let attempt = getAttempt(user.id, exam.exam_module);
  if (!attempt) {
    const { password } = await req.json().catch(() => ({}));
    if (exam.password && !same(String(password ?? ""), exam.password)) return fail("Incorrect exam password", 401);
    attempt = setAttempt(user.id, exam.exam_module, exam.duration_sec);
  }
  // every student gets their own order inside each section; `n` is the ORIGINAL question number all answers are saved against
  const order = exam.shuffle_questions ? questionOrder(paper.map((q) => q.section), user.id, exam.exam_module, attempt.startedAt) : paper.map((_, i) => i);
  return ok({
    name: exam.exam_name, endsAt: attempt.endsAt, serverNow: Date.now(),
    questions: order.map((i) => ({ n: i + 1, type: paper[i].type, section: paper[i].section, options: paper[i].options, image: paper[i].image })),
  });
});

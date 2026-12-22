import { canSeeExam, getExam, readImage } from "@/lib/exams";
import { getAttempt } from "@/lib/session";
import { hasSubmitted } from "@/lib/results";
import { currentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Question images are private: during a started attempt, for review after submitting a closed exam, or for staff. */
export async function GET(_: Request, { params }: { params: { module: string; file: string } }) {
  const user = await currentUser().catch(() => null);
  const exam = await getExam(params.module).catch(() => null);
  if (!user || !exam) return new Response("Not found", { status: 404 });

  let allowed = user.role !== "student" || !!getAttempt(user.id, exam.exam_module);
  if (!allowed && canSeeExam(exam, user) && !exam.active) allowed = await hasSubmitted(user, exam.exam_module).catch(() => false);
  if (!allowed) return new Response("Forbidden", { status: 403 });

  const img = await readImage(exam.exam_module, params.file);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(img.buf, { headers: { "Content-Type": img.type, "Cache-Control": "private, max-age=3600" } });
}

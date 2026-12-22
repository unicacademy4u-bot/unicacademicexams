import { notFound, redirect } from "next/navigation";
import { getAttempt } from "@/lib/session";
import { currentUser } from "@/lib/auth";
import { canSeeExam, getExam, publicExam } from "@/lib/exams";
import { hasSubmitted } from "@/lib/results";
import ExamRunner from "@/components/ExamRunner";

export const dynamic = "force-dynamic";

export default async function ExamPage({ params }: { params: { module: string } }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const exam = await getExam(params.module);
  if (!exam || !canSeeExam(exam, user)) notFound();
  if (!exam.active) redirect("/dashboard");

  const submitted = await hasSubmitted(user, exam.exam_module).catch(() => false);
  const resuming = !!getAttempt(user.id, exam.exam_module);

  return (
    <ExamRunner
      exam={publicExam(exam)}
      candidate={{ name: user.name, stdId: user.stdId }}
      storageKey={`unic:${exam.exam_module}:${user.id}`}
      alreadySubmitted={submitted}
      resuming={resuming && !submitted}
    />
  );
}

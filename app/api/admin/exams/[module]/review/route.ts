import { guard } from "@/lib/auth";
import { buildReview } from "@/lib/review";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Staff: the same question-wise review a student sees, for any student (?sid=STUDENT_ID). */
export const GET = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const sid = new URL(req.url).searchParams.get("sid")?.trim();
  if (!sid) return fail("sid is required");
  const review = await buildReview(params.module, sid);
  return review ? ok({ review }) : fail("No processed result for this student and exam. Upload the answer key first.", 404);
});

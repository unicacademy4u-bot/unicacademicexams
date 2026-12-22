import "server-only";
import { hasura } from "@/lib/hasura";
import type { User } from "@/lib/auth";

/** The old exam pages stored the student's ID in both `s_id` and `email`; keep using it as the key. */
export const examKey = (u: Pick<User, "stdId" | "email">) => u.stdId || u.email;

/** Raw submissions (uniqdata) — only used to know "has this student submitted?" */
export async function submissionDates(u: User, module?: string): Promise<{ exam_module: string; timedate: string }[]> {
  const where: Record<string, unknown> = { s_id: { _eq: examKey(u) } };
  if (module) where.exam_module = { _eq: module };
  const d = await hasura<{ uniqdata: { exam_module: string; timedate: string }[] }>(
    `query($w: uniqdata_bool_exp!){ uniqdata(where:$w, order_by:{timedate: desc}){ exam_module timedate } }`, { w: where });
  return d.uniqdata;
}
export const hasSubmitted = async (u: User, module: string) => (await submissionDates(u, module)).length > 0;

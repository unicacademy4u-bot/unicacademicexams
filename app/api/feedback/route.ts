import { hasura } from "@/lib/hasura";
import { examKey } from "@/lib/results";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

export const POST = (req: Request) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const { class_id, rating, feedback_text } = await req.json().catch(() => ({}));
  if (!class_id || !(rating >= 1 && rating <= 5)) return fail("Choose a rating from 1 to 5");
  await hasura(
    `mutation($o:class_feedback_insert_input!){ insert_class_feedback_one(object:$o, on_conflict:{constraint:class_feedback_class_std_key, update_columns:[rating,feedback_text]}){ id } }`,
    { o: { class_id: Number(class_id), std_id: examKey(user), rating: Number(rating), feedback_text: feedback_text?.trim() || null } });
  return ok();
});

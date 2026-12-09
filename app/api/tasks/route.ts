import { hasura } from "@/lib/hasura";
import { examKey } from "@/lib/results";
import { tasksForStudent } from "@/lib/tasks";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Student: tasks for me (everyone / my programme / my batch) + my own submission. */
export const GET = () => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  return ok({ tasks: await tasksForStudent(user) });
});

/** Student: submit / update my work for a task (before it is graded). */
export const POST = (req: Request) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const { task_id, submission_link, submission_text } = await req.json().catch(() => ({}));
  if (!task_id || (!submission_link?.trim() && !submission_text?.trim())) return fail("Add a link or some text to submit");
  if (submission_link && !/^https?:\/\//i.test(submission_link.trim())) return fail("The link must start with http:// or https://");

  const existing = await hasura<{ task_submissions: { graded_at: string | null }[] }>(
    `query($t:Int!,$s:String!){ task_submissions(where:{task_id:{_eq:$t},std_id:{_eq:$s}}){ graded_at } }`, { t: Number(task_id), s: examKey(user) });
  if (existing.task_submissions[0]?.graded_at) return fail("This work has already been graded");

  await hasura(
    `mutation($o:task_submissions_insert_input!){ insert_task_submissions_one(object:$o, on_conflict:{constraint:task_submissions_task_id_std_id_key, update_columns:[submission_link,submission_text,submitted_at]}){ id } }`,
    { o: { task_id: Number(task_id), std_id: examKey(user), submission_link: submission_link?.trim() || null, submission_text: submission_text?.trim() || null, submitted_at: new Date().toISOString() } });
  return ok();
});

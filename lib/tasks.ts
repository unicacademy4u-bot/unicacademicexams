import "server-only";
import { hasura } from "@/lib/hasura";
import { audience } from "@/lib/scope";
import { examKey } from "@/lib/results";
import type { User } from "@/lib/auth";

export type StudentTask = {
  id: number; title: string; task_type: string | null; subject: string | null; total_marks: number | null; due_date: string | null; due_time: string | null;
  attachment_link: string | null; description: string | null; created_at: string; who_create_at: string | null;
  submission: { submission_link: string | null; submission_text: string | null; submitted_at: string; marks_obtained: number | null; feedback: string | null; graded_at: string | null } | null;
};

/** Tasks aimed at this student (everyone / their programme / their batch) with their own submission attached. */
export async function tasksForStudent(user: Pick<User, "programmeId" | "batchId" | "stdId" | "email">): Promise<StudentTask[]> {
  const d = await hasura<{ tasks: any[]; task_submissions: any[] }>(
    `query($w:tasks_bool_exp,$s:String!){
       tasks(where:$w, order_by:[{due_date:desc_nulls_last},{created_at:desc}], limit:200){ id title task_type subject total_marks due_date due_time attachment_link description created_at who_create_at }
       task_submissions(where:{std_id:{_eq:$s}}){ task_id submission_link submission_text submitted_at marks_obtained feedback graded_at } }`,
    { w: audience(user), s: examKey(user) });
  const mine = new Map(d.task_submissions.map((s) => [s.task_id, s]));
  return d.tasks.map((t) => ({ ...t, submission: mine.get(t.id) ?? null }));
}

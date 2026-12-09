import { hasura } from "@/lib/hasura";
import { guard, type User } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { num, pick } from "@/lib/admin";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const WRITABLE = ["title", "task_type", "subject", "total_marks", "due_date", "due_time", "attachment_link", "description", "programme_id", "batch_id"];
const LIST = "id title task_type subject total_marks due_date due_time attachment_link description programme_id batch_id created_by_id who_create_at created_at";

/** Faculty may only open / edit / grade tasks they created; admins can do all. */
async function ownTask(user: User, id: number) {
  const t = (await hasura<{ tasks_by_pk: any }>(`query($id:Int!){ tasks_by_pk(id:$id){ ${LIST} } }`, { id })).tasks_by_pk;
  return t && (user.role === "admin" || t.created_by_id === user.id) ? t : null;
}

/** GET list (with submitted / graded counts)  ·  GET ?task_id= → submissions with student names + who hasn't submitted */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const taskId = new URL(req.url).searchParams.get("task_id");
  if (taskId) {
    const t = await ownTask(g.user, Number(taskId));
    if (!t) return fail("Task not found, or it isn't yours", 404);
    const subs = (await hasura<{ task_submissions: any[] }>(`query($t:Int!){ task_submissions(where:{task_id:{_eq:$t}}, order_by:{submitted_at:asc}){ id std_id submission_link submission_text submitted_at marks_obtained feedback graded_at } }`, { t: t.id })).task_submissions;
    const target = t.batch_id ? { batch_id: { _eq: t.batch_id } } : t.programme_id ? { programme_id: { _eq: t.programme_id } } : null;
    const who = target
      ? (await hasura<{ user_student: any[] }>(`query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}){ std_id name } }`, { w: { _and: [target, { user_role: { _eq: "student" } }, { active_status: { _eq: true } }] } })).user_student
      : (await hasura<{ user_student: any[] }>(`query($i:[String!]){ user_student(where:{std_id:{_in:$i}}){ std_id name } }`, { i: subs.map((s) => s.std_id) })).user_student;
    const names = new Map(who.map((w: any) => [w.std_id, w.name]));
    return ok({
      task: t,
      submissions: subs.map((s) => ({ ...s, name: names.get(s.std_id) ?? s.std_id })),
      pending: who.filter((w: any) => !subs.some((s) => s.std_id === w.std_id)).map((w: any) => ({ std_id: w.std_id, name: w.name })),
    });
  }
  const where = g.user.role === "faculty" ? { created_by_id: { _eq: g.user.id } } : {};
  const tasks = (await hasura<{ tasks: any[] }>(`query($w:tasks_bool_exp){ tasks(where:$w, order_by:[{due_date:desc_nulls_last},{created_at:desc}], limit:300){ ${LIST} } }`, { w: where })).tasks;
  const ids = tasks.map((t) => t.id);
  const subs = ids.length ? (await hasura<{ task_submissions: { task_id: number; graded_at: string | null }[] }>(`query($i:[Int!]){ task_submissions(where:{task_id:{_in:$i}}){ task_id graded_at } }`, { i: ids })).task_submissions : [];
  return ok({ tasks: tasks.map((t) => ({ ...t, submitted: subs.filter((s) => s.task_id === t.id).length, graded: subs.filter((s) => s.task_id === t.id && s.graded_at).length })) });
});

export const POST = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const o = pick(await req.json().catch(() => ({})), WRITABLE) as Record<string, any>;
  if (!o.title?.trim()) return fail("Title is required");
  for (const k of ["programme_id", "batch_id", "total_marks"]) o[k] = num(o[k]);
  if (o.batch_id) { const b = await hasura<{ batches_by_pk: { programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ programme_id } }`, { id: o.batch_id }); if (b.batches_by_pk) o.programme_id = b.batches_by_pk.programme_id; }
  o.created_by_id = g.user.id; o.who_create_at = g.user.name;
  const d = await hasura<{ insert_tasks_one: { id: number } }>(`mutation($o:tasks_insert_input!){ insert_tasks_one(object:$o){ id } }`, { o });
  await audit(g.user, "task.create", "task", d.insert_tasks_one.id, { title: o.title });
  return ok({ id: d.insert_tasks_one.id });
});

export const PUT = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const b = await req.json().catch(() => ({}));
  if (b.grade) {
    const { submission_id, marks_obtained, feedback } = b.grade;
    if (!submission_id) return fail("submission_id is required");
    const sub = (await hasura<{ task_submissions_by_pk: { task_id: number } | null }>(`query($id:Int!){ task_submissions_by_pk(id:$id){ task_id } }`, { id: Number(submission_id) })).task_submissions_by_pk;
    const t = sub && (await ownTask(g.user, sub.task_id));
    if (!t) return fail("You can only grade your own tasks", 403);
    const m = num(marks_obtained);
    if (m !== null && (m < 0 || (t.total_marks && m > t.total_marks))) return fail(`Marks must be between 0 and ${t.total_marks ?? "the total"}`);
    await hasura(`mutation($id:Int!,$s:task_submissions_set_input!){ update_task_submissions_by_pk(pk_columns:{id:$id}, _set:$s){ id } }`,
      { id: Number(submission_id), s: { marks_obtained: m, feedback: feedback || null, graded_at: new Date().toISOString() } });
    return ok();
  }
  if (!b.id) return fail("id is required");
  if (!(await ownTask(g.user, Number(b.id)))) return fail("You can only change your own tasks", 403);
  const set = pick(b, WRITABLE) as Record<string, any>;
  for (const k of ["programme_id", "batch_id", "total_marks"]) if (k in set) set[k] = num(set[k]);
  if (set.batch_id) { const bb = await hasura<{ batches_by_pk: { programme_id: number } | null }>(`query($id:Int!){ batches_by_pk(batch_id:$id){ programme_id } }`, { id: set.batch_id }); if (bb.batches_by_pk) set.programme_id = bb.batches_by_pk.programme_id; }
  await hasura(`mutation($id:Int!,$s:tasks_set_input!){ update_tasks_by_pk(pk_columns:{id:$id}, _set:$s){ id } }`, { id: Number(b.id), s: set });
  await audit(g.user, "task.update", "task", b.id);
  return ok();
});

export const DELETE = (req: Request) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return fail("id is required");
  if (!(await ownTask(g.user, id))) return fail("You can only delete your own tasks", 403);
  await hasura(`mutation($id:Int!){ delete_tasks_by_pk(id:$id){ id } }`, { id });
  await audit(g.user, "task.delete", "task", id);
  return ok();
});

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ledgersFor } from "@/lib/feesdb";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Find a student to collect from (name / ID / mobile / email) with their current balance. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("fsadmin", "staff"); if (g.error) return g.error;
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q || q.length < 2) return ok({ results: [] });
  const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
  const d = await hasura<{ user_student: any[] }>(
    `query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}, limit:10){ user_id name std_id class_name mobile active_status } }`,
    { w: { _or: ["name", "email_id", "std_id", "mobile"].map((f) => ({ [f]: { _ilike: like } })) } });
  const led = await ledgersFor(d.user_student.map((u) => u.user_id));
  return ok({ results: d.user_student.map((u) => ({ ...u, balance: led.get(u.user_id)?.balance ?? 0, overdue: led.get(u.user_id)?.overdue ?? 0 })) });
});

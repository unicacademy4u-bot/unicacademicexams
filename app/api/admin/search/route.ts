import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Quick student finder for the top bar (admin). */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q || q.length < 2) return ok({ results: [] });
  const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
  const d = await hasura<{ user_student: any[] }>(
    `query($w:user_student_bool_exp){ user_student(where:$w, order_by:{name:asc}, limit:8){ user_id name std_id class_name user_role active_status } }`,
    { w: { _or: ["name", "email_id", "std_id", "mobile"].map((f) => ({ [f]: { _ilike: like } })) } });
  return ok({ results: d.user_student });
});

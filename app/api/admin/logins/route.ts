import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Recent sign-in attempts (admin only). ?failed=1 shows only failures; ?q= filters by ID/email. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const where: Record<string, unknown> = {};
  if (u.get("failed") === "1") where.success = { _eq: false };
  if (u.get("q")?.trim()) where.identifier = { _ilike: `%${u.get("q")!.trim().toLowerCase()}%` };
  const rows = (await hasura<{ login_attempts: any[] }>(
    `query($w:login_attempts_bool_exp){ login_attempts(where:$w, order_by:{created_at:desc}, limit:200){ id identifier user_id success reason ip user_agent created_at } }`, { w: where })).login_attempts;
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  const people = ids.length ? (await hasura<{ user_student: { user_id: number; name: string }[] }>(`query($i:[Int!]){ user_student(where:{user_id:{_in:$i}}){ user_id name } }`, { i: ids })).user_student : [];
  const names = new Map(people.map((p) => [p.user_id, p.name]));
  return ok({ logins: rows.map((r) => ({ ...r, name: r.user_id ? names.get(r.user_id) ?? null : null })) });
});

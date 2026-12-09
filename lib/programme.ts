import "server-only";
import { hasura } from "@/lib/hasura";

/** Same grouping rules the setup script uses to link existing students. */
export function programmeCodeFor(className: string): string | null {
  const c = className.toLowerCase();
  if (c.includes("jee")) return "JEE";
  if (c.includes("neet")) return "NEET";
  if (/^(engineering|diploma|b\.sc|bca|b\.com)/.test(c)) return "COLLEGE";
  if (c.startsWith("class")) return "SCHOOL";
  return null;
}
export async function programmeIdFor(className: string): Promise<number | null> {
  const code = programmeCodeFor(className);
  if (!code) return null;
  const d = await hasura<{ programmes: { programme_id: number }[] }>(`query($c:String!){ programmes(where:{code:{_eq:$c}}, limit:1){ programme_id } }`, { c: code });
  return d.programmes[0]?.programme_id ?? null;
}

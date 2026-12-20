import { currentUser, homeFor, type Role } from "@/lib/auth";
import { setSession } from "@/lib/session";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Switch to another role this person has been mapped to (student ↔ faculty ↔ admin ↔ finance admin). */
export const POST = (req: Request) => safe(async () => {
  const user = await currentUser();
  if (!user) return fail("Please log in again", 401);
  const { role } = await req.json().catch(() => ({}));
  if (!user.roles.includes(role as Role)) return fail("You don't have that role", 403);
  setSession({ id: user.id, role });
  return ok({ role, target: homeFor(role as Role) });
});

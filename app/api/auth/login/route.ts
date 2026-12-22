import { hasura } from "@/lib/hasura";
import { setSession } from "@/lib/session";
import { hashPassword, isHash, verifyPassword } from "@/lib/password";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

const MAX_FAILS = 5, WINDOW_MIN = 15;

const FIND = `query($emails:[String!]!,$s:String!){
  user_student(where:{_or:[{email_id:{_in:$emails}},{std_id:{_eq:$s}}]}, limit:1){ user_id password user_role active_status }
}`;
const log = (o: Record<string, unknown>) =>
  hasura(`mutation($o:login_attempts_insert_input!){ insert_login_attempts_one(object:$o){ id } }`, { o }).catch((e) => console.error("login log", e));

export async function POST(req: Request) {
  const { identifier, password } = await req.json().catch(() => ({}));
  const id = String(identifier ?? "").trim();
  if (!id || !password) return fail("Email / Student ID and password are required");

  const key = id.toLowerCase().slice(0, 200);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 60) || null;
  const user_agent = (req.headers.get("user-agent") ?? "").slice(0, 250);

  try {
    // too many recent failures for this ID → temporary lock (the same message whether or not the account exists)
    const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString();
    const recent = await hasura<{ login_attempts_aggregate: { aggregate: { count: number } } }>(
      `query($i:String!,$t:timestamptz!){ login_attempts_aggregate(where:{identifier:{_eq:$i}, success:{_eq:false}, created_at:{_gte:$t}}){ aggregate{ count } } }`, { i: key, t: since });
    if (recent.login_attempts_aggregate.aggregate.count >= MAX_FAILS) {
      await log({ identifier: key, success: false, reason: "locked", ip, user_agent });
      return fail(`Too many wrong attempts. Please try again in ${WINDOW_MIN} minutes.`, 429);
    }

    const data = await hasura<{ user_student: { user_id: number; password: string; user_role: string; active_status: boolean }[] }>(FIND, { emails: [...new Set([id, key])], s: id });
    const u = data.user_student[0];
    if (!u || !verifyPassword(password, u.password)) {
      await log({ identifier: key, user_id: u?.user_id ?? null, success: false, reason: u ? "bad_password" : "unknown_user", ip, user_agent });
      return fail("Invalid ID or password", 401);   // same message for "no such user" and "wrong password"
    }
    if (u.active_status === false) {
      await log({ identifier: key, user_id: u.user_id, success: false, reason: "inactive", ip, user_agent });
      return fail("This account is inactive. Please contact the academy.", 403);
    }

    // success: note it, record last login, and upgrade a legacy plain-text password to a bcrypt hash
    const set: Record<string, unknown> = { last_login_at: new Date().toISOString() };
    if (!isHash(u.password)) set.password = hashPassword(password);
    await Promise.all([
      log({ identifier: key, user_id: u.user_id, success: true, reason: "ok", ip, user_agent }),
      hasura(`mutation($id:Int!,$s:user_student_set_input!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:$s){ user_id } }`, { id: u.user_id, s: set }).catch((e) => console.error("last_login", e)),
    ]);

    setSession({ id: u.user_id });
    return ok({ role: u.user_role ?? "student", target: ({ student: "/dashboard", fsadmin: "/admin/fees", staff: "/admin/enquiries" } as Record<string, string>)[u.user_role ?? "student"] ?? "/admin" });
  } catch (e) {
    console.error("login", e);
    return fail("Server error. Please try again.", 500);
  }
}

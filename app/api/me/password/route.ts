import { hasura } from "@/lib/hasura";
import { hashPassword, verifyPassword } from "@/lib/password";
import { fail, ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Change my own password (needs the current one). */
export const POST = (req: Request) => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  const { current, next } = await req.json().catch(() => ({}));
  if (!current || !next) return fail("Enter your current and new password");
  if (String(next).length < 6) return fail("The new password must be at least 6 characters");
  if (next === current) return fail("The new password must be different from the current one");
  const d = await hasura<{ user_student_by_pk: { password: string } }>(`query($id:Int!){ user_student_by_pk(user_id:$id){ password } }`, { id: user.id });
  if (!verifyPassword(String(current), d.user_student_by_pk.password)) return fail("Your current password is not correct", 403);
  await hasura(`mutation($id:Int!,$p:String!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:{password:$p}){ user_id } }`, { id: user.id, p: hashPassword(String(next)) });
  return ok({ message: "Password changed." });
});

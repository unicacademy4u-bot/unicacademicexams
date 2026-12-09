import { hasura } from "@/lib/hasura";
import { ok, requireUser, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** "I've looked at my notifications" — resets the unread count. */
export const POST = () => safe(async () => {
  const { user, error } = await requireUser();
  if (error) return error;
  await hasura(`mutation($id:Int!){ update_user_student_by_pk(pk_columns:{user_id:$id}, _set:{notifications_seen_at:"now()"}){ user_id } }`, { id: user.id });
  return ok();
});

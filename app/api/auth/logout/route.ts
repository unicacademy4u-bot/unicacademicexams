import { clearSession } from "@/lib/session";
import { ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST() {
  clearSession();
  return ok();
}

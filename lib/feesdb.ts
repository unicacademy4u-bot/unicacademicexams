import "server-only";
import { hasura } from "@/lib/hasura";
import { buildLedger, type Due, type Ledger, type Pay } from "@/lib/fees";

export const IST_TODAY = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
export const MODES = ["cash", "upi", "card", "bank", "cheque", "online"] as const;

/** Ledgers (balance, overdue …) for the given students, or for everyone who has any fee record. */
export async function ledgersFor(userIds?: number[]): Promise<Map<number, Ledger>> {
  const w = userIds ? { user_id: { _in: userIds.length ? userIds : [0] } } : {};
  const [dues, pays] = await Promise.all([
    hasura<{ fee_dues: (Due & { user_id: number })[] }>(`query($w:fee_dues_bool_exp){ fee_dues(where:$w){ due_id user_id label amount due_date plan_id } }`, { w }),
    hasura<{ fee_payments: (Pay & { user_id: number })[] }>(`query($w:fee_payments_bool_exp){ fee_payments(where:$w){ payment_id user_id amount kind status } }`, { w }),
  ]);
  const ids = new Set<number>([...dues.fee_dues.map((d) => d.user_id), ...pays.fee_payments.map((p) => p.user_id), ...(userIds ?? [])]);
  const out = new Map<number, Ledger>(); const today = IST_TODAY();
  for (const id of ids) out.set(id, buildLedger(dues.fee_dues.filter((d) => d.user_id === id), pays.fee_payments.filter((p) => p.user_id === id), today));
  return out;
}

export async function usersByIds(ids: number[]) {
  if (!ids.length) return new Map<number, { user_id: number; name: string; std_id: string | null; class_name: string | null; batch_id: number | null; programme_id: number | null; mobile: string | null; active_status: boolean }>();
  const d = await hasura<{ user_student: any[] }>(`query($i:[Int!]){ user_student(where:{user_id:{_in:$i}}){ user_id name std_id class_name batch_id programme_id mobile active_status } }`, { i: ids });
  return new Map(d.user_student.map((u) => [u.user_id, u]));
}

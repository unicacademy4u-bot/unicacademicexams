import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { ledgersFor, usersByIds } from "@/lib/feesdb";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** ?type=outstanding | defaulters  (optional batch_id / programme_id) — who owes what. */
export const GET = (req: Request) => safe(async () => {
  const g = await guard("fsadmin"); if (g.error) return g.error;
  const u = new URL(req.url).searchParams;
  const type = u.get("type") === "defaulters" ? "defaulters" : "outstanding";
  const ledgers = await ledgersFor();
  const people = await usersByIds([...ledgers.keys()]);
  const batchNames = new Map((await hasura<{ batches: { batch_id: number; name: string }[] }>(`{ batches{ batch_id name } }`)).batches.map((b) => [b.batch_id, b.name]));

  let rows = [...ledgers.entries()].map(([uid, l]) => {
    const p = people.get(uid);
    return { user_id: uid, name: p?.name ?? "—", std_id: p?.std_id ?? "", class_name: p?.class_name ?? "", mobile: p?.mobile ?? "", batch_id: p?.batch_id ?? null, programme_id: p?.programme_id ?? null,
      batch: p?.batch_id ? batchNames.get(p.batch_id) ?? "" : "", active: p?.active_status ?? true,
      netDue: l.netDue, paid: l.netPaid, balance: l.balance, overdue: l.overdue, nextDue: l.nextDue };
  });
  if (u.get("batch_id")) rows = rows.filter((r) => r.batch_id === Number(u.get("batch_id")));
  if (u.get("programme_id")) rows = rows.filter((r) => r.programme_id === Number(u.get("programme_id")));
  rows = type === "defaulters" ? rows.filter((r) => r.overdue > 0).sort((a, b) => b.overdue - a.overdue) : rows.filter((r) => r.balance > 0).sort((a, b) => b.balance - a.balance);
  const sum = (f: (r: (typeof rows)[number]) => number) => Math.round(rows.reduce((s, r) => s + f(r), 0) * 100) / 100;
  return ok({ type, rows, totals: { students: rows.length, netDue: sum((r) => r.netDue), paid: sum((r) => r.paid), balance: sum((r) => r.balance), overdue: sum((r) => r.overdue) } });
});

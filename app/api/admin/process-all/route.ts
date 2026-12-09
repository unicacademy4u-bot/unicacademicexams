import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { processExam } from "@/lib/process";
import { ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Re-computes results for every exam that has an answer key (used once after migrating old data). */
export const POST = () => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  const keys = (await hasura<{ answer_keys: { exam_module: string }[] }>(`{ answer_keys{ exam_module } }`)).answer_keys;
  const out: { exam: string; processed: number; note?: string }[] = [];
  for (const k of keys) { const r = await processExam(k.exam_module); out.push({ exam: k.exam_module, processed: r.processed, note: r.missing }); }
  return ok({ exams: out, total: out.reduce((a, b) => a + b.processed, 0) });
});

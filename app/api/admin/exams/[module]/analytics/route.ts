import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { getExam } from "@/lib/exams";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

type R = { s_id: string; name: string; programme_id: number | null; correct: number; wrong: number; skipped: number; marks: number | null; max_marks: number | null; rank: number; tab_switches: number; hidden_sec: number; section_stats: Record<string, { correct: number; wrong: number; skipped: number; total: number }>; detail: { n: number; status: string }[]; time_spent_sec: number };

export const GET = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin", "faculty"); if (g.error) return g.error;
  const exam = await getExam(params.module);
  if (!exam) return fail("Exam not found", 404);
  const programme = new URL(req.url).searchParams.get("programme_id");
  const where: Record<string, unknown> = { exam_module: { _eq: params.module } };
  if (programme) where.programme_id = { _eq: Number(programme) };
  const d = await hasura<{ exam_results: R[] }>(
    `query($w:exam_results_bool_exp){ exam_results(where:$w, order_by:[{rank:asc},{name:asc}]){ s_id name programme_id correct wrong skipped marks max_marks rank section_stats detail time_spent_sec tab_switches hidden_sec } }`, { w: where });
  const rows = d.exam_results.map((r) => ({ ...r, marks: r.marks === null ? null : Number(r.marks), max_marks: r.max_marks === null ? null : Number(r.max_marks) }));

  const metric = (r: R) => r.marks ?? r.correct;
  const vals = rows.map(metric).sort((a, b) => a - b);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const median = vals.length ? (vals[Math.floor((vals.length - 1) / 2)] + vals[Math.ceil((vals.length - 1) / 2)]) / 2 : 0;

  const sections: Record<string, { correct: number; total: number; wrong: number }> = {};
  const qAcc: Record<number, { right: number; wrong: number; skipped: number }> = {};
  for (const r of rows) {
    for (const [s, v] of Object.entries(r.section_stats ?? {})) {
      const a = (sections[s] ??= { correct: 0, total: 0, wrong: 0 });
      a.correct += v.correct; a.wrong += v.wrong; a.total += v.total;
    }
    for (const q of r.detail ?? []) {
      const a = (qAcc[q.n] ??= { right: 0, wrong: 0, skipped: 0 });
      if (q.status === "correct") a.right++; else if (q.status === "wrong") a.wrong++; else a.skipped++;
    }
  }
  return ok({
    exam: { module: exam.exam_module, name: exam.exam_name, active: exam.active },
    stats: { students: rows.length, average: Math.round(avg * 100) / 100, median, highest: vals.at(-1) ?? 0, lowest: vals[0] ?? 0, hasMarks: rows.some((r) => r.marks !== null) },
    sections: Object.entries(sections).map(([name, v]) => ({ name, avgCorrectPct: v.total ? Math.round((v.correct / v.total) * 100) : 0, wrongPct: v.total ? Math.round((v.wrong / v.total) * 100) : 0 })),
    questions: Object.entries(qAcc).map(([n, v]) => ({ n: +n, ...v, accuracy: rows.length ? Math.round((v.right / rows.length) * 100) : 0 })).sort((a, b) => a.n - b.n),
    ranks: rows.map((r) => ({ rank: r.rank, s_id: r.s_id, name: r.name, programme_id: r.programme_id, marks: r.marks, maxMarks: r.max_marks, correct: r.correct, wrong: r.wrong, skipped: r.skipped, minutes: Math.round((r.time_spent_sec ?? 0) / 60), tabSwitches: r.tab_switches ?? 0, hiddenSec: r.hidden_sec ?? 0 })),
  });
});

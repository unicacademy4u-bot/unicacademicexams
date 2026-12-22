import "server-only";
import { hasura } from "@/lib/hasura";
import { getExam, loadPaper } from "@/lib/exams";
import { questionOrder, startedAtFromMarks } from "@/lib/shuffle";
import { score, type Marking } from "@/lib/scoring";

type Sub = { exam_module: string; s_id: string; name: string; correct: string; responses: string; timedate: string; marks: string | null; integrity: { tabSwitches?: number; hiddenSec?: number } | null };
const safeJson = <T,>(s: string, f: T): T => { try { return JSON.parse(s) as T; } catch { return f; } };

/**
 * Re-computes every student's result for one exam from the raw submissions (uniqdata)
 * using the answer key stored in the DB, and writes them to exam_results.
 * Called automatically when a key is uploaded/edited and whenever a submission arrives after a key exists.
 */
export async function processExam(module: string): Promise<{ processed: number; missing?: string }> {
  const k = await hasura<{ answer_keys_by_pk: { answers: string[]; marking: Marking } | null }>(
    `query($m:String!){ answer_keys_by_pk(exam_module:$m){ answers marking } }`, { m: module });
  const key = k.answer_keys_by_pk;
  if (!key) return { processed: 0, missing: "No answer key uploaded for this exam yet" };
  const paper = await loadPaper(module);
  if (!paper) return { processed: 0, missing: "Question paper files for this exam are missing" };
  const sections = paper.map((q) => q.section);
  const shuffled = !!(await getExam(module))?.shuffle_questions;

  const { uniqdata } = await hasura<{ uniqdata: Sub[] }>(
    `query($m:String!){ uniqdata(where:{exam_module:{_eq:$m}}, order_by:{timedate:desc}){ exam_module s_id name correct responses timedate marks integrity } }`, { m: module });
  const latest = new Map<string, Sub>();
  for (const s of uniqdata) if (!latest.has(s.s_id)) latest.set(s.s_id, s); // newest attempt per student

  const ids = [...latest.keys()];
  const people = ids.length
    ? (await hasura<{ user_student: { user_id: number; std_id: string; programme_id: number | null }[] }>(
        `query($ids:[String!]){ user_student(where:{std_id:{_in:$ids}}){ user_id std_id programme_id } }`, { ids })).user_student
    : [];
  const byStd = new Map(people.map((p) => [p.std_id, p]));

  const rows = ids.map((id) => {
    const s = latest.get(id)!;
    const time = safeJson<Record<string, number>>(s.correct, {});
    const sc = score(safeJson(s.responses, {}), key.answers, sections, key.marking, time);
    const who = byStd.get(id);
    // the position this student saw each question at (so the review can say "you saw this as #7")
    const started = startedAtFromMarks(s.marks);
    if (shuffled && who && started) {
      const order = questionOrder(sections, who.user_id, module, started);
      const pos = new Array(sections.length).fill(0); order.forEach((orig, p) => { pos[orig] = p + 1; });
      sc.rows.forEach((row, i) => { (row as { pos?: number }).pos = pos[i]; });
    }
    return {
      exam_module: module, s_id: id, user_id: who?.user_id ?? null, name: s.name, programme_id: who?.programme_id ?? null,
      correct: sc.correct, wrong: sc.wrong, skipped: sc.skipped, marks: sc.marks, max_marks: sc.maxMarks,
      section_stats: sc.bySection, detail: sc.rows, submitted_at: s.timedate,
      time_spent_sec: Math.round(Object.values(time).reduce((a, b) => a + (Number(b) || 0), 0)), rank: null as number | null,
      tab_switches: s.integrity?.tabSwitches ?? 0, hidden_sec: s.integrity?.hiddenSec ?? 0,
    };
  });

  // competition ranking by marks (ties share a rank); without marks, rank by correct answers
  const metric = (r: (typeof rows)[number]) => r.marks ?? r.correct;
  const sorted = [...rows].sort((a, b) => metric(b) - metric(a));
  sorted.forEach((r, i) => { r.rank = i > 0 && metric(r) === metric(sorted[i - 1]) ? sorted[i - 1].rank : i + 1; });

  for (let i = 0; i < rows.length; i += 200) {
    await hasura(
      `mutation($o:[exam_results_insert_input!]!){ insert_exam_results(objects:$o, on_conflict:{constraint:exam_results_module_sid_key,
         update_columns:[user_id,name,programme_id,correct,wrong,skipped,marks,max_marks,rank,section_stats,detail,time_spent_sec,tab_switches,hidden_sec,submitted_at,processed_at]}){ affected_rows } }`,
      { o: rows.slice(i, i + 200).map((r) => ({ ...r, processed_at: new Date().toISOString() })) });
  }
  // per-question class statistics (difficulty, average time) — used by every student's review and by the admin analysis
  const stats = sections.map((section, i) => {
    const q = { exam_module: module, q_no: i + 1, section, attempted: 0, correct: 0, wrong: 0, skipped: 0, unseen: 0, avg_sec: null as number | null };
    let secSum = 0, secN = 0;
    for (const r of rows) {
      const d = (r.detail as { status: string; sec: number | null }[])[i];
      if (d.status === "correct") { q.correct++; q.attempted++; } else if (d.status === "wrong") { q.wrong++; q.attempted++; }
      else if (d.status === "unseen") q.unseen++; else q.skipped++;
      if (d.sec !== null) { secSum += d.sec; secN++; }
    }
    q.avg_sec = secN ? Math.round(secSum / secN) : null;
    return q;
  });
  await hasura(
    `mutation($o:[exam_question_stats_insert_input!]!){ insert_exam_question_stats(objects:$o, on_conflict:{constraint:exam_question_stats_pkey, update_columns:[section,attempted,correct,wrong,skipped,unseen,avg_sec]}){ affected_rows } }`, { o: stats });
  await hasura(`mutation($m:String!,$n:Int!){ update_answer_keys_by_pk(pk_columns:{exam_module:$m}, _set:{processed_count:$n, processed_at:"now()"}){ exam_module } }`, { m: module, n: rows.length });
  return { processed: rows.length };
}

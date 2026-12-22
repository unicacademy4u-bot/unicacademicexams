import "server-only";
import { hasura } from "@/lib/hasura";
import { getExam, loadPaper } from "@/lib/exams";
import { difficultyFor, gradeFor, GRADE_TEXT, remarkFor } from "@/lib/grade";
import type { Marking } from "@/lib/scoring";

type Detail = { n: number; section: string; given: string; key: string | null; status: "correct" | "wrong" | "skipped" | "unseen"; marks?: number | null; sec?: number | null; pos?: number };

export type Review = Awaited<ReturnType<typeof buildReview>>;

/**
 * One student's complete question-wise review for an exam, built ONLY from exam_results + exam_question_stats.
 * Callers must already have checked who may see it (student: published & closed; staff: always).
 */
export async function buildReview(module: string, sId: string) {
  const exam = await getExam(module);
  if (!exam) return null;

  const [mine, everyone, qstats, key, who, paper] = await Promise.all([
    hasura<{ exam_results: any[] }>(
      `query($m:String!,$s:String!){ exam_results(where:{exam_module:{_eq:$m}, s_id:{_eq:$s}}, limit:1){ name correct wrong skipped marks max_marks rank detail section_stats time_spent_sec submitted_at processed_at } }`, { m: module, s: sId }),
    hasura<{ exam_results: { marks: number | null; correct: number }[] }>(`query($m:String!){ exam_results(where:{exam_module:{_eq:$m}}){ marks correct } }`, { m: module }),
    hasura<{ exam_question_stats: any[] }>(`query($m:String!){ exam_question_stats(where:{exam_module:{_eq:$m}}, order_by:{q_no:asc}){ q_no attempted correct wrong skipped unseen avg_sec } }`, { m: module }),
    hasura<{ answer_keys_by_pk: { marking: Marking } | null }>(`query($m:String!){ answer_keys_by_pk(exam_module:$m){ marking } }`, { m: module }),
    hasura<{ user_student: any[] }>(`query($s:String!){ user_student(where:{_or:[{std_id:{_eq:$s}},{email_id:{_eq:$s}}]}, limit:1){ name email_id std_id class_name school_name } }`, { s: sId }),
    loadPaper(module),
  ]);
  const r = mine.exam_results[0];
  if (!r) return null;

  const marking = key.answer_keys_by_pk?.marking ?? null;
  const detail = r.detail as Detail[];
  const total = detail.length;
  const n = everyone.exam_results.length;
  const stat = new Map(qstats.exam_question_stats.map((q) => [q.q_no, q]));

  const correct = r.correct as number, wrong = r.wrong as number;
  const notVisited = detail.filter((d) => d.status === "unseen").length;
  const notAnswered = detail.filter((d) => d.status === "skipped").length;
  const attempted = correct + wrong;
  const marks = r.marks === null ? null : Number(r.marks);
  const maxMarks = r.max_marks === null ? null : Number(r.max_marks);
  const positive = marking ? correct * marking.correct : null;
  const negative = marking ? wrong * Math.abs(marking.wrong) : null;
  const percentage = marks !== null && maxMarks ? Math.max(0, Math.round((marks / maxMarks) * 1000) / 10) : Math.round((correct / Math.max(1, total)) * 1000) / 10;
  const accuracy = attempted ? Math.round((correct / attempted) * 1000) / 10 : 0;
  const attemptPct = Math.round((attempted / Math.max(1, total)) * 1000) / 10;
  const grade = gradeFor(percentage);
  const timeSec = detail.reduce((a, d) => a + (d.sec ?? 0), 0) || r.time_spent_sec || 0;

  const scores = everyone.exam_results.map((x) => (x.marks === null ? x.correct : Number(x.marks)));
  const mine_ = marks ?? correct;
  const average = n ? Math.round((scores.reduce((a, b) => a + b, 0) / n) * 100) / 100 : null;
  const highest = n ? Math.max(...scores) : null;
  const betterThan = n > 1 ? Math.round((scores.filter((x) => x < mine_).length / (n - 1)) * 100) : null;

  const questions = detail.map((d, i) => {
    const st = stat.get(d.n);
    const sample = st ? st.correct + st.wrong + st.skipped + st.unseen : 0;
    const classCorrectPct = sample ? Math.round((st.correct / sample) * 100) : null;
    const hardness = sample ? Math.round(((sample - st.correct) / sample) * 100) : null;
    return {
      n: d.n, pos: d.pos ?? null, section: d.section, type: paper?.[i]?.type ?? "MCQ", options: (paper?.[i]?.options ?? []) as string[], hasImage: !!paper?.[i]?.image,
      status: d.status, given: d.given, key: d.key, marks: d.marks ?? null, sec: d.sec ?? null,
      classAvgSec: st?.avg_sec ?? null, classCorrectPct, hardness, difficulty: hardness === null ? null : difficultyFor(hardness),
    };
  });

  const sections = Object.entries(r.section_stats as Record<string, any>).map(([name, v]) => ({
    name, total: v.total, correct: v.correct, wrong: v.wrong, skipped: v.skipped, marks: v.marks ?? null,
    maxMarks: marking ? v.total * marking.correct : null, accuracy: v.correct + v.wrong ? Math.round((v.correct / (v.correct + v.wrong)) * 100) : 0,
    attemptPct: Math.round(((v.correct + v.wrong) / Math.max(1, v.total)) * 100), sec: v.sec ?? null,
  }));
  const ranked = [...sections].filter((s) => s.total > 0).sort((a, b) => (b.marks !== null && a.marks !== null ? b.marks / (b.maxMarks || 1) - a.marks / (a.maxMarks || 1) : b.correct / b.total - a.correct / a.total));

  // things worth looking at first
  const easyMissed = questions.filter((q) => q.difficulty === "Easy" && q.status !== "correct").map((q) => q.n);
  const hardRight = questions.filter((q) => (q.difficulty === "Hard" || q.difficulty === "Very hard") && q.status === "correct").map((q) => q.n);
  const slowest = [...questions].filter((q) => q.sec !== null).sort((a, b) => (b.sec as number) - (a.sec as number)).slice(0, 5).map((q) => ({ n: q.n, sec: q.sec as number, classAvgSec: q.classAvgSec, status: q.status }));

  const u = who.user_student[0];
  return {
    student: { name: u?.name ?? r.name, stdId: u?.std_id ?? sId, email: u?.email_id ?? "", className: u?.class_name ?? "", schoolName: u?.school_name ?? "" },
    exam: { module, name: exam.exam_name, durationMin: Math.round(exam.duration_sec / 60), totalQuestions: total, submittedAt: r.submitted_at, processedAt: r.processed_at },
    marking,
    summary: {
      total, attempted, correct, wrong, notAnswered, notVisited, positive, negative, marks, maxMarks, percentage, grade, gradeText: GRADE_TEXT[grade],
      accuracy, attemptPct, rank: r.rank as number | null, participants: n, average, highest, betterThan, timeSec, avgSecPerQuestion: attempted ? Math.round(timeSec / Math.max(1, total)) : null,
      remark: remarkFor({ accuracy, attemptPct, wrong, skipped: notAnswered + notVisited, total, lostToNegatives: negative }),
    },
    sections,
    insights: { strongest: ranked[0]?.name ?? null, weakest: ranked.length > 1 ? ranked[ranked.length - 1].name : null, easyMissed, hardRight, slowest },
    questions,
    hasTimes: detail.some((d) => d.sec !== undefined && d.sec !== null),
  };
}

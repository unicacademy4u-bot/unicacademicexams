import "server-only";
import fs from "node:fs";
import path from "node:path";
import { hasura } from "@/lib/hasura";
import { audience, canSee } from "@/lib/scope";

export type ExamRow = {
  exam_module: string; exam_name: string; programme_id: number | null; batch_id: number | null; active: boolean; duration_sec: number;
  total_questions: number; start_time: string | null; password: string | null; instructions: string[]; shuffle_questions: boolean;
};
export type Question = { type: "MCQ" | "MSQ" | "NAT"; section: string; options: string[]; image: string | null };

const EXAM_FIELDS = `exam_module exam_name programme_id batch_id active duration_sec total_questions start_time password instructions shuffle_questions`;
const DATA = path.join(process.cwd(), "data");

export async function getExam(module: string): Promise<ExamRow | null> {
  const d = await hasura<{ exams_by_pk: ExamRow | null }>(`query($m:String!){ exams_by_pk(exam_module:$m){ ${EXAM_FIELDS} } }`, { m: module });
  return d.exams_by_pk;
}
export async function listExams(where: Record<string, unknown> = {}): Promise<ExamRow[]> {
  const d = await hasura<{ exams: ExamRow[] }>(`query($w:exams_bool_exp){ exams(where:$w, order_by:[{start_time:desc_nulls_last},{created_at:desc}]){ ${EXAM_FIELDS} } }`, { w: where });
  return d.exams;
}
/** Exams a student may see: open to all, or aimed at their programme / batch. */
export const listExamsForStudent = (u: { programmeId: number | null; batchId: number | null }) => listExams(audience(u));

/** What the browser may see about an exam — never the password. */
export function publicExam(e: ExamRow) {
  return {
    module: e.exam_module, name: e.exam_name, active: e.active, durationMin: Math.round(e.duration_sec / 60),
    totalQuestions: e.total_questions, startTime: e.start_time, needsPassword: !!e.password, instructions: e.instructions ?? [],
  };
}
export type PublicExam = ReturnType<typeof publicExam>;

export const canSeeExam = (e: ExamRow, u: { programmeId: number | null; batchId: number | null }) => canSee(e, u);

/* ───────── question papers: database first, old data/ files as a fallback ───────── */
export type PaperRow = { q_no: number; type: Question["type"]; section: string; options: string[]; image_id: number | null };

export async function paperRows(module: string): Promise<PaperRow[]> {
  const d = await hasura<{ exam_questions: PaperRow[] }>(
    `query($m:String!){ exam_questions(where:{exam_module:{_eq:$m}}, order_by:{q_no:asc}){ q_no type section options image_id } }`, { m: module });
  return d.exam_questions;
}

function legacyPaper(module: string): Question[] | null {
  const file = path.join(DATA, "papers", `${path.basename(module)}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/** `image` is the question number as a string (served by /api/exams/<m>/image/<n>) or a legacy file name. */
export async function loadPaper(module: string): Promise<Question[] | null> {
  const rows = await paperRows(module);
  if (rows.length) return rows.map((r) => ({ type: r.type, section: r.section, options: r.options, image: r.image_id ? String(r.q_no) : null }));
  return legacyPaper(module);
}
export async function hasPaper(module: string): Promise<boolean> {
  const d = await hasura<{ exam_questions_aggregate: { aggregate: { count: number } } }>(
    `query($m:String!){ exam_questions_aggregate(where:{exam_module:{_eq:$m}}){ aggregate{ count } } }`, { m: module });
  return d.exam_questions_aggregate.aggregate.count > 0 || !!legacyPaper(module);
}

export async function readImage(module: string, file: string): Promise<{ buf: Buffer; type: string } | null> {
  const n = parseInt(path.basename(file), 10);
  if (Number.isFinite(n)) {
    const q = await hasura<{ exam_questions: { image_id: number | null }[] }>(
      `query($m:String!,$n:Int!){ exam_questions(where:{exam_module:{_eq:$m}, q_no:{_eq:$n}}, limit:1){ image_id } }`, { m: module, n });
    const id = q.exam_questions[0]?.image_id;
    if (id) {
      const im = await hasura<{ exam_images_by_pk: { mime: string; data: string } | null }>(`query($i:Int!){ exam_images_by_pk(image_id:$i){ mime data } }`, { i: id });
      if (im.exam_images_by_pk) return { buf: Buffer.from(im.exam_images_by_pk.data, "base64"), type: im.exam_images_by_pk.mime };
    }
  }
  const base = path.join(DATA, "images", path.basename(module), path.basename(file));
  const p = [base, `${base}.jpg`, `${base}.png`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!p) return null;
  return { buf: fs.readFileSync(p), type: p.endsWith(".png") ? "image/png" : "image/jpeg" };
}

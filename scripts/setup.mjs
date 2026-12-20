// One-command database setup + data migration:
//   npm run setup
// 1) runs db/schema.sql (all tables; old JSON attendance is copied into attendance_records)  2) tracks the tables in Hasura  3) seeds programmes
// 4) links existing students to programmes  5) copies exams + answer keys from data/*.json into the DB
// 6) imports old paper files into the DB; then (in the app) “Process all results” fills exam_results.   Safe to run more than once.
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";

for (const f of [".env.local", ".env"]) {
  if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const GQL = process.env.HASURA_URL, SECRET = process.env.HASURA_SECRET;
if (!GQL || !SECRET) throw new Error("Set HASURA_URL and HASURA_SECRET in .env.local first");
const BASE = GQL.replace(/\/v1\/graphql\/?$/, "");
const H = { "Content-Type": "application/json", "x-hasura-admin-secret": SECRET };
const post = async (url, body) => { const r = await fetch(BASE + url, { method: "POST", headers: H, body: JSON.stringify(body) }); return { ok: r.ok, json: await r.json() }; };
const gql = async (query, variables) => { const r = await fetch(GQL, { method: "POST", headers: H, body: JSON.stringify({ query, variables }) }); const j = await r.json(); if (j.errors) throw new Error(j.errors[0].message); return j.data; };
const sql = async (s) => { const r = await post("/v2/query", { type: "run_sql", args: { source: "default", sql: s } }); if (!r.ok) throw new Error(JSON.stringify(r.json)); return r.json; };

console.log("1/6 creating tables …");
await sql(fs.readFileSync("db/schema.sql", "utf8"));

console.log("2/6 tracking tables in Hasura …");
for (const t of ["programmes", "exams", "exam_images", "exam_questions", "answer_keys", "exam_results", "exam_question_stats", "class_feedback", "classes", "attendance", "tasks", "task_submissions", "user_student", "uniqdata", "login_attempts", "audit_log", "academic_years", "batches", "subjects", "attendance_records", "timetable_slots", "announcements", "enquiries", "user_roles", "fee_plans", "fee_dues", "fee_payments"]) {
  const r = await post("/v1/metadata", { type: "pg_track_table", args: { source: "default", table: { schema: "public", name: t } } });
  if (!r.ok && !/already tracked/i.test(JSON.stringify(r.json))) console.log("   ! could not track", t, r.json.error ?? "");
}

console.log("3/6 programmes …");
const PROGRAMMES = [
  ["JEE", "JEE (Main & Advanced)", "JEE Foundation / Main / Advanced / Dropper batches"],
  ["NEET", "NEET", "NEET Foundation / UG / Dropper batches"],
  ["SCHOOL", "School tuition (Class 6–12)", "CBSE / State Board / ICSE school classes"],
  ["COLLEGE", "College & Diploma", "Engineering, Diploma, B.Sc, BCA, B.Com"],
];
for (const [code, name, description] of PROGRAMMES)
  await gql(`mutation($o: programmes_insert_input!){ insert_programmes_one(object:$o, on_conflict:{constraint: programmes_code_key, update_columns:[]}){ programme_id } }`, { o: { code, name, description } });
const progs = (await gql(`{ programmes { programme_id code } }`)).programmes;
const pid = Object.fromEntries(progs.map((p) => [p.code, p.programme_id]));

console.log("4/6 linking existing students to programmes (by their class name) …");
const rules = [["JEE", "%JEE%"], ["NEET", "%NEET%"], ["COLLEGE", "Engineering"], ["COLLEGE", "Diploma"], ["COLLEGE", "B.Sc"], ["COLLEGE", "BCA"], ["COLLEGE", "B.Com"], ["SCHOOL", "Class %"]];
for (const [code, pat] of rules)
  await sql(`UPDATE user_student SET programme_id=${pid[code]} WHERE programme_id IS NULL AND COALESCE(user_role,'student')='student' AND class_name ILIKE '${pat}';`);

console.log("4a/6 academic year, subjects, default batches …");
{
  const now = new Date(); const y = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;   // academic year starts in June
  const yname = `${y}-${String((y + 1) % 100).padStart(2, "0")}`, ycode = `${String(y).slice(2)}${String((y + 1) % 100).padStart(2, "0")}`;
  const hasCurrent = (await gql(`{ academic_years_aggregate(where:{is_current:{_eq:true}}){ aggregate{ count } } }`)).academic_years_aggregate.aggregate.count > 0;
  await gql(`mutation($o:academic_years_insert_input!){ insert_academic_years_one(object:$o, on_conflict:{constraint:academic_years_name_key, update_columns:[]}){ year_id } }`,
    { o: { name: yname, start_date: `${y}-06-01`, end_date: `${y + 1}-05-31`, is_current: !hasCurrent } });
  const yearId = (await gql(`query($n:String!){ academic_years(where:{name:{_eq:$n}}){ year_id } }`, { n: yname })).academic_years[0].year_id;
  for (const [code, name] of [["MATHS", "Mathematics"], ["PHYSICS", "Physics"], ["CHEMISTRY", "Chemistry"], ["BIOLOGY", "Biology"]])
    await gql(`mutation($o:subjects_insert_input!){ insert_subjects_one(object:$o, on_conflict:{constraint:subjects_code_key, update_columns:[]}){ subject_id } }`, { o: { code, name } });
  const progList = (await gql(`{ programmes{ programme_id code name } }`)).programmes;
  for (const p of progList) {
    const code = `${p.code}-${ycode}-A`;
    await gql(`mutation($o:batches_insert_input!){ insert_batches_one(object:$o, on_conflict:{constraint:batches_code_key, update_columns:[]}){ batch_id } }`,
      { o: { programme_id: p.programme_id, year_id: yearId, code, name: `${p.name} ${yname} · Batch A`, start_date: `${y}-06-01`, end_date: `${y + 1}-05-31` } });
    const b = (await gql(`query($c:String!){ batches(where:{code:{_eq:$c}}){ batch_id } }`, { c: code })).batches[0].batch_id;
    // existing students without a batch join their programme's default batch (change later in Users / bulk move)
    await sql(`UPDATE user_student SET batch_id=${b} WHERE batch_id IS NULL AND programme_id=${p.programme_id} AND COALESCE(user_role,'student')='student';`);
  }
  console.log("   year", yname, "· batches:", progList.map((p) => `${p.code}-${ycode}-A`).join(", "));
}

console.log("4b/6 first admin account …");
const admins = (await gql(`{ user_student_aggregate(where:{user_role:{_eq:"admin"}}){ aggregate{ count } } }`)).user_student_aggregate.aggregate.count;
if (admins > 0) console.log("   - an admin already exists, nothing to do");
else if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters");
  const d = await gql(`mutation($o:user_student_insert_input!){ insert_user_student_one(object:$o){ std_id email_id } }`, {
    o: { name: process.env.ADMIN_NAME || "Administrator", email_id: process.env.ADMIN_EMAIL.trim().toLowerCase(), mobile: "0000000000", class_name: "Staff", school_name: "UNIC Academy",
         password: bcrypt.hashSync(process.env.ADMIN_PASSWORD, 10), user_role: "admin", active_status: true } });
  console.log("   + admin created:", d.insert_user_student_one.email_id, "(ID", d.insert_user_student_one.std_id + ")  — change the password after first login, then remove ADMIN_PASSWORD from .env.local");
} else console.log("   ! NO ADMIN YET. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.local and run  npm run setup  again.");

console.log("5/6 copying exams + answer keys from data/*.json …");
const parseStart = (s) => {
  const m = String(s ?? "").match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let h = +m[4] % 12; if (/PM/i.test(m[6] ?? "")) h += 12; else if (!m[6]) h = +m[4];
  const p = (n) => String(n).padStart(2, "0");
  return `${m[1]}-${p(m[2])}-${p(m[3])}T${p(h)}:${m[5]}:00+05:30`;
};
const exams = JSON.parse(fs.readFileSync("data/exams.json", "utf8"));
const keys = JSON.parse(fs.readFileSync("data/answer-keys.json", "utf8"));
for (const e of exams) {
  await gql(`mutation($o: exams_insert_input!){ insert_exams_one(object:$o, on_conflict:{constraint: exams_pkey, update_columns:[]}){ exam_module } }`, {
    o: { exam_module: e.module, exam_name: e.name, active: e.active, duration_sec: e.durationSec, total_questions: e.totalQuestions,
         start_time: parseStart(e.startTime), password: e.password || null, instructions: e.instructions } });
  if (keys[e.module])
    await gql(`mutation($o: answer_keys_insert_input!){ insert_answer_keys_one(object:$o, on_conflict:{constraint: answer_keys_pkey, update_columns:[]}){ exam_module } }`, {
      o: { exam_module: e.module, answers: keys[e.module], uploaded_by: "migration",
           marking: e.scoring === "none" ? null : { correct: 4, wrong: -1, unattempted: 0 }, published: !e.active } });
}

console.log("6/6 importing old question papers (data/papers + data/images) into the database …");
if (fs.existsSync("data/papers")) {
  for (const e of exams) {
    const pf = path.join("data/papers", `${e.module}.json`);
    if (!fs.existsSync(pf)) continue;
    const have = await gql(`query($m:String!){ exam_questions_aggregate(where:{exam_module:{_eq:$m}}){ aggregate{ count } } }`, { m: e.module });
    if (have.exam_questions_aggregate.aggregate.count > 0) { console.log("   -", e.module, "already in database"); continue; }
    const qs = JSON.parse(fs.readFileSync(pf, "utf8"));
    const rows = [];
    for (let i = 0; i < qs.length; i++) {
      let image_id = null;
      if (qs[i].image) {
        const f = path.join("data/images", e.module, qs[i].image);
        if (fs.existsSync(f)) {
          const d = await gql(`mutation($o:exam_images_insert_input!){ insert_exam_images_one(object:$o){ image_id } }`, {
            o: { exam_module: e.module, mime: f.endsWith(".png") ? "image/png" : "image/jpeg", data: fs.readFileSync(f).toString("base64") } });
          image_id = d.insert_exam_images_one.image_id;
        }
      }
      rows.push({ exam_module: e.module, q_no: i + 1, type: qs[i].type, section: qs[i].section, options: qs[i].options, image_id });
    }
    await gql(`mutation($o:[exam_questions_insert_input!]!){ insert_exam_questions(objects:$o){ affected_rows } }`, { o: rows });
    console.log("   +", e.module, qs.length, "questions");
  }
}
console.log("   (after this succeeds you can delete the data/papers and data/images folders to slim the repo)");
console.log("done.");
console.log("\nDatabase ready. Now start the app, log in as an admin, open  Exams & results  and press  “Process all results”");
console.log("— that scores every old submission into the exam_results table using the keys that were just copied.");
console.log("");

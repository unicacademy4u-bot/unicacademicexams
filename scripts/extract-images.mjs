// One-time migration: splits the old `unic_text_*.json` / `questions_updated.json`
// files (which embedded every question image as base64) into
//   data/papers/<EXAM_MODULE>.json      -> small JSON, no images
//   data/images/<EXAM_MODULE>/<n>.<ext> -> real image files
// Usage: node scripts/extract-images.mjs /path/to/unicexam-main
import fs from "node:fs";
import path from "node:path";

const src = process.argv[2];
if (!src) throw new Error("pass the old project folder as the first argument");

const config = JSON.parse(fs.readFileSync(path.join(src, "exam_config.json"), "utf8"));
let before = 0, after = 0;

for (const exam of config) {
  const file = path.join(src, exam.question_file.replace(/^\//, ""));
  const raw = fs.readFileSync(file);
  before += raw.length;
  const questions = JSON.parse(raw.toString("utf8"));
  const dir = path.join("data/images", exam.exam_module);
  fs.mkdirSync(dir, { recursive: true });

  const slim = questions.map((q, i) => {
    let image = null;
    if (q.image_base64) {
      const buf = Buffer.from(q.image_base64, "base64");
      const ext = buf[0] === 0x89 ? "png" : "jpg";
      fs.writeFileSync(path.join(dir, `${i + 1}.${ext}`), buf);
      image = `${i + 1}.${ext}`;
    }
    return { type: q.type || "MCQ", section: q.section || "General", options: q.options || [], image };
  });
  const out = JSON.stringify(slim);
  fs.writeFileSync(path.join("data/papers", `${exam.exam_module}.json`), out);
  after += out.length;
  console.log(exam.exam_module.padEnd(22), slim.length, "questions");
}
console.log(`question JSON: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e3).toFixed(1)} KB (images now real files)`);

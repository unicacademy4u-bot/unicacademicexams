/** Port of the old isCorrect(): supports exact match, "a OR b", "a;b" (multi) and numeric equality. */
export function isCorrect(user: string, key: string): boolean {
  const u = String(user ?? "").trim();
  const k = String(key ?? "").trim();
  if (!u || !k) return false;

  if (k.includes("OR")) return k.split("OR").map((s) => s.trim()).includes(u);
  if (k.includes(";")) {
    const a = k.split(";").map((s) => s.trim()).sort();
    const b = u.split(";").map((s) => s.trim()).sort();
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  const range = k.match(/^(-?\d+(?:\.\d+)?)\s*to\s*(-?\d+(?:\.\d+)?)$/i);
  if (range && u !== "" && !isNaN(Number(u))) return Number(u) >= Number(range[1]) && Number(u) <= Number(range[2]);
  if (!isNaN(Number(u)) && !isNaN(Number(k))) return Number(u) === Number(k);
  return u === k;
}

export type QResult = { n: number; section: string; given: string; key: string | null; status: "correct" | "wrong" | "skipped" | "unseen"; marks: number | null; sec: number | null };

export type Marking = { correct: number; wrong: number; unattempted?: number } | null;

/** `times` = seconds spent per question, keyed by 0-based index (as saved by the exam screen). */
export function score(responses: Record<string, string>, keys: string[] | null, sections: string[], marking: Marking, times: Record<string, number> = {}) {
  const rows: QResult[] = sections.map((section, i) => {
    const given = responses[`q${i + 1}`] ?? "NV";
    const key = keys?.[i] ?? null;
    let status: QResult["status"];
    if (given === "NV") status = "unseen";
    else if (given === "N" || given === "") status = "skipped";
    else if (key === null) status = "skipped";
    else status = isCorrect(given, key) ? "correct" : "wrong";
    const m = !keys || !marking ? null : status === "correct" ? marking.correct : status === "wrong" ? marking.wrong : marking.unattempted ?? 0;
    const t = times[String(i)];
    return { n: i + 1, section, given: given === "NV" || given === "N" ? "" : given, key, status, marks: m, sec: Number.isFinite(t) ? Math.round(t) : null };
  });

  const count = (s: QResult["status"]) => rows.filter((r) => r.status === s).length;
  const correct = count("correct"), wrong = count("wrong");
  const skippedN = count("skipped") + count("unseen");
  const marks = keys && marking ? correct * marking.correct + wrong * marking.wrong + skippedN * (marking.unattempted ?? 0) : null;

  const bySection: Record<string, { correct: number; wrong: number; skipped: number; total: number; marks: number | null; sec: number }> = {};
  for (const r of rows) {
    const s = (bySection[r.section] ??= { correct: 0, wrong: 0, skipped: 0, total: 0, marks: marking && keys ? 0 : null, sec: 0 });
    s.total++; s.sec += r.sec ?? 0; if (s.marks !== null && r.marks !== null) s.marks += r.marks;
    if (r.status === "correct") s.correct++;
    else if (r.status === "wrong") s.wrong++;
    else s.skipped++;
  }
  return { rows, correct, wrong, skipped: count("skipped") + count("unseen"), marks, maxMarks: marking ? rows.length * marking.correct : null, bySection, hasKey: !!keys };
}

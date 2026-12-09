/** Grade bands, difficulty and remarks — same rules as the original result pages. */
export function gradeFor(pct: number): "A+" | "A" | "B" | "C" | "D" {
  return pct >= 85 ? "A+" : pct >= 70 ? "A" : pct >= 55 ? "B" : pct >= 40 ? "C" : "D";
}
export const GRADE_TEXT: Record<string, string> = { "A+": "Outstanding", A: "Excellent", B: "Good", C: "Average", D: "Needs improvement" };
export const GRADE_SCALE = "A+ 85–100% · A 70–84% · B 55–69% · C 40–54% · D below 40%";

/** hardness % = share of the class that did NOT get the question right. */
export function difficultyFor(hardnessPct: number): "Easy" | "Medium" | "Hard" | "Very hard" {
  return hardnessPct >= 75 ? "Very hard" : hardnessPct >= 50 ? "Hard" : hardnessPct >= 30 ? "Medium" : "Easy";
}

export function remarkFor(s: { accuracy: number; attemptPct: number; wrong: number; skipped: number; total: number; lostToNegatives: number | null }): string {
  if (s.accuracy >= 85 && s.attemptPct >= 75) return "🏆 Excellent balance of speed and accuracy";
  if (s.accuracy >= 80 && s.attemptPct < 60) return "🎯 Very accurate — attempt more questions next time";
  if (s.wrong >= Math.max(5, s.total * 0.25)) return s.lostToNegatives ? `⚠️ ${s.lostToNegatives} marks lost to wrong answers — attempt only when fairly sure` : "⚠️ Many wrong answers — attempt only when fairly sure";
  if (s.skipped >= s.total * 0.4) return "📚 Many questions skipped — build confidence with more practice";
  if (s.accuracy < 60) return "❌ Too many wrong answers — be more selective";
  return "✅ Balanced attempt";
}

export function fmtSec(sec: number | null | undefined): string {
  if (sec === null || sec === undefined) return "—";
  const s = Math.round(sec);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

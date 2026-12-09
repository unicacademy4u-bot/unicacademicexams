/**
 * Per-student question order. Sections stay in their original order (like the real exam) but the questions
 * INSIDE each section are shuffled with a seed made from (student, exam, start time) — so the order is
 * different for every student yet identical if the same student reloads or resumes.
 * Returns 0-based original indexes in the order the student will see them.
 */
function seedFrom(text: string): number {           // xmur3-style string hash
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) { h = Math.imul(h ^ text.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
function rng(seed: number) {                          // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function questionOrder(sections: string[], userId: number, module: string, startedAt: number): number[] {
  const rand = rng(seedFrom(`${userId}|${module}|${startedAt}`));
  const bySection = new Map<string, number[]>();
  sections.forEach((s, i) => bySection.set(s, [...(bySection.get(s) ?? []), i]));
  const out: number[] = [];
  for (const idx of bySection.values()) {
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }   // Fisher–Yates
    out.push(...idx);
  }
  return out;
}

/** "2026-12-09T05:01:02.000Z" + "2026-12-09T03:31:02.000Z" (end then start, as the old app stored it) → start time in ms. */
export function startedAtFromMarks(marks: string | null | undefined): number | null {
  if (!marks || marks.length < 48) return null;
  const t = Date.parse(marks.slice(24, 48));
  return Number.isFinite(t) ? t : null;
}

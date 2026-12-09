/**
 * Turns whatever the admin pastes/uploads into an ordered answer list.
 * Accepted:  JSON array · one answer per line · "1,B" / "2:C" / "3=D" lines · a single comma-separated line · CSV with header.
 * Special answers are kept verbatim: "3 OR -2" (either), "A;C" (multiple), "2 to 3" (range).
 */
export function parseKey(raw: string): string[] {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) return [];
  if (text.startsWith("[")) { try { return (JSON.parse(text) as unknown[]).map((x) => String(x).trim()); } catch {} }

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1) return lines[0].split(/[,\t]/).map((x) => x.trim());

  const numbered: Record<number, string> = {};
  let allNumbered = true;
  for (const l of lines) {
    const m = l.match(/^q?(\d+)\s*[,:=\t.)]\s*(.+)$/i);
    if (m) numbered[+m[1]] = m[2].trim().replace(/^"|"$/g, ""); else allNumbered = false;
  }
  if (allNumbered) {
    const max = Math.max(...Object.keys(numbered).map(Number));
    return Array.from({ length: max }, (_, i) => numbered[i + 1] ?? "");
  }
  // header row such as "Question,Answer" is dropped; otherwise one answer per line
  const body = /^[a-z ]+[,\t][a-z ]+$/i.test(lines[0]) && !/^[a-d]$/i.test(lines[0]) ? lines.slice(1) : lines;
  return body.map((l) => l.replace(/^"|"$/g, ""));
}

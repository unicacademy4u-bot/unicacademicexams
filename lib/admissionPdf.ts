import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SITE } from "@/lib/site";
import { studyLabel } from "@/lib/study";
import { daysLabel, timeLabel } from "@/lib/timeslot";
import { photoBytes } from "@/lib/photo";

export type AdmissionData = {
  name: string; std_id: string | null; email_id: string | null; mobile: string | null; whatsapp_no: string | null; dob: string | null;
  class_name: string | null; school_name: string | null; school_id: string | null; school_venue: string | null;
  programme: string | null; batch: string | null; guardian_name: string | null; guardian_mobile: string | null; address: string | null;
  study_mode: string | null; study_place: string | null; pref_days: unknown; pref_slot: string | null; pref_from: string | null; pref_to: string | null;
  joined_on: string | null; created_at: string | null; photo: string | null;
};

const NAVY = rgb(0.059, 0.122, 0.361), GOLD = rgb(0.984, 0.749, 0.141), INK = rgb(0.1, 0.12, 0.2), MUTE = rgb(0.4, 0.45, 0.55), SOFT = rgb(0.945, 0.957, 0.98), LINE = rgb(0.84, 0.87, 0.92);
const W = 595.28, H = 841.89, M = 36;

/** The standard PDF fonts only know Western characters — anything else becomes "?" instead of breaking the file. */
const clean = (s: unknown) => String(s ?? "").replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?").trim();
const dmy = (v: string | null) => (v ? new Date(v).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

function wrap(text: string, font: PDFFont, size: number, max: number): string[] {
  const out: string[] = []; let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= max) line = next; else { if (line) out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out.length ? out : [""];
}

export async function buildAdmissionPdf(d: AdmissionData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Admission form - ${clean(d.name)}`); pdf.setAuthor("UNIC Academy"); pdf.setSubject("Admission form");
  const page = pdf.addPage([W, H]);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const Y = (top: number) => H - top;                                          // work from the top of the page, like a form
  const text = (t: string, x: number, top: number, size: number, font = reg, color = INK) => page.drawText(clean(t), { x, y: Y(top) - size * 0.8, size, font, color });

  // ── header band ────────────────────────────────────────────────────────────
  page.drawRectangle({ x: 0, y: Y(92), width: W, height: 92, color: NAVY });
  page.drawRectangle({ x: 0, y: Y(96), width: W, height: 4, color: GOLD });
  page.drawCircle({ x: M + 24, y: Y(46), size: 24, color: GOLD });
  page.drawText("U", { x: M + 24 - bold.widthOfTextAtSize("U", 28) / 2, y: Y(46) - 10, size: 28, font: bold, color: NAVY });
  text("UNIC ACADEMY", M + 62, 24, 22, bold, rgb(1, 1, 1));
  text("CLARITY   |   CONFIDENCE   |   CONQUER", M + 62, 52, 8.5, bold, GOLD);
  text(`${SITE.place}   |   ${SITE.contact.phone}   |   ${SITE.contact.email}`, M + 62, 68, 8, reg, rgb(0.8, 0.85, 0.95));
  const tw = bold.widthOfTextAtSize("ADMISSION FORM", 13);
  text("ADMISSION FORM", W - M - tw, 30, 13, bold, rgb(1, 1, 1));
  const sid = clean(d.std_id) || "-"; const sw = reg.widthOfTextAtSize(`Admission No: ${sid}`, 9);
  text(`Admission No: ${sid}`, W - M - sw, 52, 9, reg, rgb(0.8, 0.85, 0.95));
  const dt = `Date: ${dmy(d.joined_on || d.created_at) || dmy(new Date().toISOString())}`; text(dt, W - M - reg.widthOfTextAtSize(dt, 9), 66, 9, reg, rgb(0.8, 0.85, 0.95));

  // ── photo (right) ──────────────────────────────────────────────────────────
  const PW = 112, PH = 149, PX = W - M - PW, PT = 116;
  page.drawRectangle({ x: PX - 3, y: Y(PT + PH) - 3, width: PW + 6, height: PH + 6, color: GOLD });
  page.drawRectangle({ x: PX, y: Y(PT + PH), width: PW, height: PH, color: rgb(1, 1, 1) });
  let hasPhoto = false;
  if (d.photo) { try { const img = await pdf.embedJpg(photoBytes(d.photo)); page.drawImage(img, { x: PX, y: Y(PT + PH), width: PW, height: PH }); hasPhoto = true; } catch { /* unreadable photo → placeholder */ } }
  if (!hasPhoto) { const t = "PASTE PHOTO"; text(t, PX + (PW - bold.widthOfTextAtSize(t, 9)) / 2, PT + PH / 2 - 8, 9, bold, MUTE); const t2 = "HERE"; text(t2, PX + (PW - bold.widthOfTextAtSize(t2, 9)) / 2, PT + PH / 2 + 4, 9, bold, MUTE); }

  // ── helpers for sections ───────────────────────────────────────────────────
  function section(title: string, top: number, left: number, width: number, rows: [string, string][], cols: number): number {
    const gap = 14, colW = (width - 20 - gap * (cols - 1)) / cols, laid: { lines: string[]; label: string; col: number; row: number }[] = [];
    const rowH: number[] = [];
    rows.forEach(([label, value], i) => {
      const col = i % cols, row = Math.floor(i / cols), lines = wrap(clean(value) || "-", bold, 10, colW).slice(0, 3);
      laid.push({ lines, label, col, row }); rowH[row] = Math.max(rowH[row] ?? 0, 13 + lines.length * 12 + 7);
    });
    const body = rowH.reduce((a, b) => a + b, 0) + 6, total = 22 + body;
    page.drawRectangle({ x: left, y: Y(top + total), width, height: total, color: SOFT, borderColor: LINE, borderWidth: 0.6 });
    page.drawRectangle({ x: left, y: Y(top + 22), width, height: 22, color: NAVY });
    page.drawRectangle({ x: left, y: Y(top + 22), width: 4, height: 22, color: GOLD });
    text(title.toUpperCase(), left + 12, top + 7, 8.5, bold, rgb(1, 1, 1));
    laid.forEach(({ lines, label, col, row }) => {
      const x = left + 10 + col * (colW + gap), y = top + 22 + 8 + rowH.slice(0, row).reduce((a, b) => a + b, 0);
      text(label.toUpperCase(), x, y, 6.8, bold, MUTE);
      lines.forEach((ln, k) => text(ln, x, y + 11 + k * 12, 10, bold, INK));
    });
    return top + total;
  }

  // ── student details (beside the photo) ─────────────────────────────────────
  const leftW = PX - 16 - M;
  text(clean(d.name).toUpperCase(), M, 112, 16, bold, NAVY);
  const sub = [d.class_name, d.programme].filter(Boolean).map(clean).join("   |   "); if (sub) text(sub, M, 134, 9.5, reg, MUTE);
  let y = section("Student details", 154, M, leftW, [
    ["Full name", d.name], ["Student ID", d.std_id ?? ""], ["Date of birth", dmy(d.dob)], ["Class / course", d.class_name ?? ""], ["School / college", d.school_name ?? ""], ["School ID", d.school_id ?? ""],
  ], 2);
  y = Math.max(y, PT + PH + 6) + 12;

  // ── the rest, full width ───────────────────────────────────────────────────
  const full = W - 2 * M;
  y = section("Contact details", y, M, full, [
    ["Student mobile", d.mobile ?? ""], ["WhatsApp number", d.whatsapp_no ?? ""], ["Email", d.email_id ?? ""],
    ["Parent / guardian name", d.guardian_name ?? ""], ["Parent mobile", d.guardian_mobile ?? ""],
  ], 3) + 10;
  y = section("Academic details", y, M, full, [
    ["Programme", d.programme ?? ""], ["Batch", d.batch ?? ""], ["Centre / venue", d.school_venue ?? ""],
  ], 3) + 10;
  y = section("Study preference", y, M, full, [
    ["Mode of study", d.study_mode ? studyLabel(d.study_mode, d.study_place) : ""], ["Preferred days", daysLabel(d.pref_days)], ["Preferred time", timeLabel(d.pref_slot, d.pref_from, d.pref_to)],
  ], 3) + 10;
  y = section("Address", y, M, full, [["Home address", d.address ?? ""]], 1) + 14;

  // ── declaration + signatures ───────────────────────────────────────────────
  const decl = "I declare that the details given above are true. I agree to follow the rules of UNIC Academy and to attend classes regularly.";
  wrap(decl, reg, 8.5, full).forEach((ln, i) => text(ln, M, y + i * 11, 8.5, reg, MUTE));
  const sigTop = Math.max(y + 52, H - 120);
  const sig = (label: string, x: number, w: number) => { page.drawLine({ start: { x, y: Y(sigTop) }, end: { x: x + w, y: Y(sigTop) }, thickness: 0.8, color: MUTE }); text(label, x, sigTop + 4, 8, bold, MUTE); };
  const sw3 = (full - 40) / 3; sig("Student signature", M, sw3); sig("Parent / guardian signature", M + sw3 + 20, sw3); sig("Admission officer / seal", M + 2 * (sw3 + 20), sw3);

  // ── footer ─────────────────────────────────────────────────────────────────
  page.drawRectangle({ x: 0, y: 0, width: W, height: 30, color: NAVY });
  text(`Generated on ${dmy(new Date().toISOString())}   |   ${SITE.name}, ${SITE.place}`, M, 822, 7.5, reg, rgb(0.8, 0.85, 0.95));
  const ft = "CLARITY   CONFIDENCE   CONQUER"; text(ft, W - M - bold.widthOfTextAtSize(ft, 7.5), 822, 7.5, bold, GOLD);

  return pdf.save();
}

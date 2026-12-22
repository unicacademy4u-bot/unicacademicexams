/**
 * Student / enquiry photo — a compressed JPEG of at most 200 KB, kept in the database as a data URL.
 * The browser compresses it (see lib/imageCompress.ts); the server checks it again here, so nothing bigger or odd is ever stored.
 */
export const MAX_PHOTO_KB = 200;
const MAX_BYTES = MAX_PHOTO_KB * 1024;

export type PhotoResult = { ok: false; error: string } | { ok: true; photo: string | null; photo_at: string | null };

/** `undefined` → not sent (leave as it is). "" / null → remove the photo. A JPEG data URL → validate and store. */
export function cleanPhoto(v: unknown): PhotoResult | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return { ok: true, photo: null, photo_at: null };
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(v));
  if (!m) return { ok: false, error: "The photo must be a JPEG image" };
  const bytes = Buffer.from(m[1], "base64");
  if (bytes.length < 500 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return { ok: false, error: "That photo could not be read — please try another one" };
  if (bytes.length > MAX_BYTES) return { ok: false, error: `The photo is too large (maximum ${MAX_PHOTO_KB} KB)` };
  return { ok: true, photo: String(v), photo_at: new Date().toISOString() };
}

/** The columns to write for a photo change, or {} when the request did not touch the photo. */
export const photoColumns = (r: PhotoResult | undefined) => (r && r.ok ? { photo: r.photo, photo_at: r.photo_at } : {});

/** Turn the stored data URL into bytes for an <img>. */
export const photoBytes = (dataUrl: string) => Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");

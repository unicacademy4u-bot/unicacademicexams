/** Browser-side photo preparation: crop to a passport-style 3:4 portrait, shrink, and compress to a JPEG under the size limit. */
export const PHOTO_LIMIT_BYTES = 200 * 1024;
const TARGET_BYTES = 190 * 1024;                           // a little under the limit, so base64 / headers never tip it over

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file is not a readable image")); i.src = src; });
}

type Source = { el: CanvasImageSource; w: number; h: number };

function render(src: Source, width: number, height: number, quality: number): string {
  const c = document.createElement("canvas"); c.width = width; c.height = height;
  const ctx = c.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
  // centre-crop the source to the 3:4 frame ("cover")
  const frame = width / height; let sw = src.w, sh = src.h;
  if (sw / sh > frame) sw = sh * frame; else sh = sw / frame;
  ctx.drawImage(src.el, (src.w - sw) / 2, (src.h - sh) / 2, sw, sh, 0, 0, width, height);
  return c.toDataURL("image/jpeg", quality);
}

const kb = (dataUrl: string) => Math.round(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4 / 1024);

/** Returns a JPEG data URL ≤ 200 KB and its size in KB. Works for files (upload) and video frames (camera). */
export async function compressPhoto(input: File | HTMLVideoElement): Promise<{ dataUrl: string; kb: number }> {
  let src: Source;
  if (input instanceof HTMLVideoElement) src = { el: input, w: input.videoWidth, h: input.videoHeight };
  else {
    if (!/^image\//.test(input.type)) throw new Error("Please choose an image file (JPG or PNG)");
    const url = URL.createObjectURL(input);
    try { const img = await load(url); src = { el: img, w: img.naturalWidth, h: img.naturalHeight }; } finally { URL.revokeObjectURL(url); }
  }
  if (!src.w || !src.h) throw new Error("The photo could not be read");
  let width = 480, height = 640, out = "";
  for (let round = 0; round < 6; round++) {
    for (let q = 0.88; q >= 0.4; q -= 0.08) { out = render(src, width, height, q); if (out.length * 0.75 <= TARGET_BYTES) return { dataUrl: out, kb: kb(out) }; }
    width = Math.round(width * 0.82); height = Math.round(height * 0.82);      // still too big → make it smaller and try again
  }
  if (out.length * 0.75 > PHOTO_LIMIT_BYTES) throw new Error("Could not make the photo small enough — please try another one");
  return { dataUrl: out, kb: kb(out) };
}

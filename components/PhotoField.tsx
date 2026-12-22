"use client";
import { useEffect, useRef, useState } from "react";
import { compressPhoto } from "@/lib/imageCompress";

/**
 * Passport-style photo: take it with the camera or upload one. It is cropped to 3:4 and compressed to under 200 KB in the browser.
 *  current = the photo already saved (a URL), value = what the person has just chosen:  undefined → unchanged · null → removed · "data:…" → new photo.
 */
export default function PhotoField({ current, value, onChange, label = "Photo", hint, idPrefix = "photo" }: {
  current?: string | null; value: string | null | undefined; onChange: (v: string | null) => void; label?: string; hint?: string; idPrefix?: string;
}) {
  const shown = value === undefined ? current ?? null : value;
  const [cam, setCam] = useState(false); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(""); const [info, setInfo] = useState("");
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const file = useRef<HTMLInputElement>(null); const selfie = useRef<HTMLInputElement>(null);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => stop, []);

  async function openCamera() {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia) { setErr("This browser cannot open the camera here — please upload a photo instead."); return selfie.current?.click(); }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      setCam(true);
      requestAnimationFrame(() => { if (video.current && stream.current) { video.current.srcObject = stream.current; video.current.play().catch(() => {}); } });
    } catch { setErr("Camera permission was not given — please allow it, or upload a photo instead."); selfie.current?.click(); }
  }
  function closeCamera() { stop(); setCam(false); }

  async function snap() {
    if (!video.current) return; setBusy(true); setErr("");
    try { const r = await compressPhoto(video.current); onChange(r.dataUrl); setInfo(`Saved at ${r.kb} KB`); closeCamera(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not take the photo"); } finally { setBusy(false); }
  }
  async function picked(f?: File | null, el?: HTMLInputElement | null) {
    if (!f) return; setBusy(true); setErr("");
    try { const r = await compressPhoto(f); onChange(r.dataUrl); setInfo(`Compressed to ${r.kb} KB (max 200 KB)`); }
    catch (e) { setErr(e instanceof Error ? e.message : "Could not use that photo"); } finally { setBusy(false); if (el) el.value = ""; }
  }

  return (
    <div>
      <label htmlFor={`${idPrefix}-file`}>{label}</label>
      <div className="flex items-center gap-4">
        <div className="grid h-32 w-24 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-[11px] text-slate-400">
          {shown ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={shown} alt="Selected photo" className="h-full w-full object-cover" /> : <span className="px-2">No photo yet</span>}
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost !px-3 !py-1.5 !text-sm" onClick={openCamera} disabled={busy}>📷 Take photo</button>
            <button type="button" className="btn-ghost !px-3 !py-1.5 !text-sm" onClick={() => file.current?.click()} disabled={busy}>⬆ Upload</button>
            {shown && <button type="button" className="btn-ghost !px-3 !py-1.5 !text-sm !text-red-600" onClick={() => { onChange(null); setInfo(""); }}>Remove</button>}
          </div>
          <p className="text-xs text-slate-500">{busy ? "Preparing the photo…" : info || hint || "A clear face photo, plain background. It is resized and compressed to under 200 KB automatically."}</p>
          {err && <p role="alert" className="text-xs font-medium text-red-600">{err}</p>}
        </div>
      </div>
      <input id={`${idPrefix}-file`} ref={file} type="file" accept="image/*" className="sr-only" onChange={(e) => picked(e.target.files?.[0], e.target)} />
      {/* only used when the browser cannot open the camera itself: the phone's own camera app takes the picture */}
      <input ref={selfie} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => picked(e.target.files?.[0], e.target)} />

      {cam && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Take a photo">
          <div className="w-full max-w-sm rounded-2xl bg-white p-4">
            <div className="relative mx-auto aspect-[3/4] w-full overflow-hidden rounded-xl bg-black">
              <video ref={video} playsInline muted className="h-full w-full -scale-x-100 object-cover" />
              <div className="pointer-events-none absolute inset-6 rounded-[40%] border-2 border-dashed border-white/60" />
            </div>
            <p className="mt-2 text-center text-xs text-slate-500">Keep your face inside the oval, with light in front of you.</p>
            <div className="mt-3 flex justify-center gap-3">
              <button type="button" className="btn-ghost" onClick={closeCamera}>Cancel</button>
              <button type="button" className="btn-primary" onClick={snap} disabled={busy}>{busy ? "Please wait…" : "📸 Capture"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

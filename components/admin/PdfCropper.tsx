"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type Box = { page: number; x: number; y: number; w: number; h: number }; // fractions of the page (0–1)
type Shown = Box & { label: string; key: string };

/**
 * Renders a PDF page and lets the admin drag a rectangle around each question.
 * Every rectangle is cut out of the page at ~2× resolution and handed to onCrop() as a JPEG.
 */
export default function PdfCropper({ onCrop, shown }: { onCrop: (blob: Blob, box: Box) => void; shown: Shown[] }) {
  const [doc, setDoc] = useState<any>(null);
  const [pageNo, setPageNo] = useState(1);
  const [pages, setPages] = useState(0);
  const [width, setWidth] = useState(760);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [fileName, setFileName] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  async function openFile(f?: File) {
    if (!f) return;
    setErr(""); setBusy(true); setFileName(f.name);
    try {
      const pdfjs: any = await import("pdfjs-dist/build/pdf");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
      const d = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      setDoc(d); setPages(d.numPages); setPageNo(1);
    } catch (e: any) { setErr("Could not open this PDF: " + (e?.message ?? "unknown error")); setDoc(null); }
    setBusy(false);
  }

  const renderTask = useRef<any>(null);
  useEffect(() => {
    if (!doc || !canvas.current) return;
    let cancelled = false;
    (async () => {
      setBusy(true);
      try {
        const page = await doc.getPage(pageNo);
        const vp = page.getViewport({ scale: 2 });
        const c = canvas.current!; c.width = vp.width; c.height = vp.height;
        renderTask.current?.cancel?.();
        renderTask.current = page.render({ canvasContext: c.getContext("2d")!, viewport: vp });
        await renderTask.current.promise;
      } catch (e: any) { if (!cancelled && e?.name !== "RenderingCancelledException") setErr("Could not draw page: " + e?.message); }
      if (!cancelled) setBusy(false);
    })();
    return () => { cancelled = true; };
  }, [doc, pageNo]);

  const pos = (e: React.PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); return { x: Math.min(Math.max(e.clientX - r.left, 0), r.width), y: Math.min(Math.max(e.clientY - r.top, 0), r.height) }; };
  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); const p = pos(e); setDrag({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); };
  const move = (e: React.PointerEvent) => { if (drag) { const p = pos(e); setDrag({ ...drag, x1: p.x, y1: p.y }); } };

  const cut = useCallback((fx: number, fy: number, fw: number, fh: number) => {
    const c = canvas.current!; const sx = fx * c.width, sy = fy * c.height, sw = fw * c.width, sh = fh * c.height;
    const t = document.createElement("canvas"); t.width = Math.round(sw); t.height = Math.round(sh);
    const ctx = t.getContext("2d")!; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, t.width, t.height);
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, t.width, t.height);
    t.toBlob((b) => b && onCrop(b, { page: pageNo, x: fx, y: fy, w: fw, h: fh }), "image/jpeg", 0.9);
  }, [onCrop, pageNo]);

  function up() {
    if (!drag) return;
    const r = wrap.current!.getBoundingClientRect();
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1), w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    setDrag(null);
    if (w < 24 || h < 24) return; // a click, not a selection
    cut(x / r.width, y / r.height, w / r.width, h / r.height);
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <label className="btn-primary cursor-pointer !normal-case !tracking-normal !text-sm !font-semibold !text-white">
          {doc ? "Choose another PDF" : "Choose PDF"}<input type="file" accept="application/pdf" className="hidden" onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {doc && (
          <>
            <span className="max-w-[14rem] truncate text-xs text-slate-500">{fileName}</span>
            <button className="btn-ghost !px-3 !py-2" disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>←</button>
            <span className="text-sm font-semibold">Page {pageNo} / {pages}</span>
            <button className="btn-ghost !px-3 !py-2" disabled={pageNo >= pages} onClick={() => setPageNo(pageNo + 1)}>→</button>
            <select className="!w-auto" value={width} onChange={(e) => setWidth(Number(e.target.value))} aria-label="Zoom"><option value={520}>Small</option><option value={760}>Medium</option><option value={1000}>Large</option></select>
            <button className="btn-ghost !py-2" onClick={() => cut(0, 0, 1, 1)}>Use whole page</button>
          </>
        )}
      </div>
      {err && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {!doc && !busy && <p className="rounded-xl border-2 border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">Choose the question-paper PDF, then <b>drag a box around each question</b> (with its options). Each box becomes the next question.</p>}
      {busy && <p className="mb-2 text-sm text-slate-500">Loading…</p>}
      <div className={`${doc ? "" : "hidden"} overflow-auto rounded-xl bg-slate-200 p-3`}>
        <div ref={wrap} className="relative mx-auto select-none" style={{ width }}>
          <canvas ref={canvas} style={{ width: "100%", height: "auto", display: "block" }} className="rounded bg-white shadow" />
          <div className="absolute inset-0 cursor-crosshair" style={{ touchAction: "none" }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} aria-label="Drag to select a question" />
          {shown.filter((b) => b.page === pageNo).map((b) => (
            <div key={b.key} className="pointer-events-none absolute border-2 border-emerald-500 bg-emerald-400/10" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}>
              <span className="absolute -top-0 left-0 rounded-br bg-emerald-600 px-1.5 text-[11px] font-bold text-white">{b.label}</span>
            </div>
          ))}
          {drag && <div className="pointer-events-none absolute border-2 border-brand-500 bg-brand-500/15" style={{ left: Math.min(drag.x0, drag.x1), top: Math.min(drag.y0, drag.y1), width: Math.abs(drag.x1 - drag.x0), height: Math.abs(drag.y1 - drag.y0) }} />}
        </div>
      </div>
    </div>
  );
}

import { SITE } from "@/lib/site";

export default function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gold-400 text-base font-black text-brand-900">U</div>
      <div className="leading-tight">
        <div className={`text-sm font-extrabold tracking-wide ${light ? "text-white" : "text-ink"}`}>UNIC ACADEMY</div>
        <div className={`text-[11px] ${light ? "text-brand-100/80" : "text-slate-500"}`}>{SITE.tagline}</div>
      </div>
    </div>
  );
}

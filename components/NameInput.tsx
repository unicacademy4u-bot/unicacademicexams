"use client";
import type { InputHTMLAttributes } from "react";

/** A name box that turns what you type into CAPITAL letters (the cursor stays where it was). */
export default function NameInput({ value, onChange, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & { value: string; onChange: (v: string) => void }) {
  return (
    <input {...rest} value={value} autoCapitalize="characters" spellCheck={false}
      onChange={(e) => { const el = e.currentTarget, pos = el.selectionStart; onChange(el.value.toLocaleUpperCase("en-IN")); requestAnimationFrame(() => { try { el.setSelectionRange(pos, pos); } catch {} }); }}
      className={`uppercase ${rest.className ?? ""}`} />
  );
}

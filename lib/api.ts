import { NextResponse } from "next/server";
import { guard } from "@/lib/auth";

export const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });
export const ok = (data: object = {}) => NextResponse.json({ success: true, ...data });

/** Any logged-in user (student pages). */
export const requireUser = () => guard();

/** Wrap a handler so unexpected errors become a clean JSON 500 instead of a crash. */
export const safe = (fn: () => Promise<Response>) => fn().catch((e) => { console.error(e); return fail(e?.message ?? "Server error", 500); });

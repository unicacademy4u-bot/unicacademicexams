import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";

/** `role` is the role the person has switched to (checked against their mapped roles on every request). */
export type SessionUser = { id: number; role?: string };

const SESSION_COOKIE = "unic_session";
const SESSION_DAYS = 7;


function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET is missing or too short (min 16 chars)");
  return s;
}

/** Tiny signed token: base64url(payload).hmac — enough for httpOnly cookies, no extra dependency. */
export function sign<T extends object>(payload: T, ttlSec: number): string {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString("base64url");
  const mac = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verify<T = any>(token?: string): (T & { exp: number }) | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString());
    return data.exp > Date.now() / 1000 ? data : null;
  } catch {
    return null;
  }
}

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

export function setSession(user: SessionUser) {
  cookies().set(SESSION_COOKIE, sign({ user }, SESSION_DAYS * 86400), { ...cookieOpts, maxAge: SESSION_DAYS * 86400 });
}
export function clearSession() {
  cookies().delete(SESSION_COOKIE);
}
export function getSession(): SessionUser | null {
  return verify<{ user: SessionUser }>(cookies().get(SESSION_COOKIE)?.value)?.user ?? null;
}

/* ── per-exam attempt token: proves the exam password was entered and fixes the deadline server-side ── */
export type Attempt = { u: number; m: string; startedAt: number; endsAt: number };

export function setAttempt(userId: number, module: string, durationSec: number): Attempt {
  const now = Date.now();
  const attempt: Attempt = { u: userId, m: module, startedAt: now, endsAt: now + durationSec * 1000 };
  const ttl = durationSec + 15 * 60;
  cookies().set(`unic_exam_${module}`, sign(attempt, ttl), { ...cookieOpts, maxAge: ttl });
  return attempt;
}
export function getAttempt(userId: number, module: string): Attempt | null {
  const a = verify<Attempt>(cookies().get(`unic_exam_${module}`)?.value);
  return a && a.u === userId && a.m === module ? a : null;
}
export function clearAttempt(module: string) {
  cookies().delete(`unic_exam_${module}`);
}

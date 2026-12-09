import "server-only";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

export const isHash = (s: string | null | undefined) => !!s && s.startsWith("$2");
export const hashPassword = (plain: string) => bcrypt.hashSync(plain, 10);

/** Works with bcrypt hashes and with legacy plain-text passwords (constant-time compare). */
export function verifyPassword(input: string, stored: string | null): boolean {
  if (!stored) return false;
  if (isHash(stored)) return bcrypt.compareSync(input, stored);
  const a = Buffer.from(input), b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Readable random password (no 0/O/1/l/I) for bulk-imported accounts. */
export function randomPassword(len = 8): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(len), (b) => chars[b % chars.length]).join("");
}

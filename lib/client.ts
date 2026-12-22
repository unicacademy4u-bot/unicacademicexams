"use client";
import { useCallback, useEffect, useState } from "react";

export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<T & { success: boolean; message?: string }> {
  try {
    const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    return await res.json();
  } catch { return { success: false, message: "Network error" } as any; }
}

/** GET a url on mount / when it changes; returns data + reload(). */
export function useApi<T = any>(url: string | null) {
  const [data, setData] = useState<(T & { success: boolean; message?: string }) | null>(null);
  const [loading, setLoading] = useState(!!url);
  const load = useCallback(async () => {
    if (!url) return;
    setLoading(true); setData(await api<T>(url)); setLoading(false);
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, reload: load };
}

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

export const fmtDate = (d?: string | null, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  d ? new Date(d).toLocaleDateString("en-IN", opts) : "—";

/** Small CSV parser (handles quotes, commas and line breaks inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = "", q = false;
  const t = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === "," || c === "\t") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cur += c;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const ALIASES: Record<string, string> = {
  name: "name", "full name": "name", student: "name", "student name": "name",
  email: "email_id", email_id: "email_id", "email id": "email_id", "e-mail": "email_id",
  mobile: "mobile", phone: "mobile", "phone number": "mobile", "mobile number": "mobile",
  class: "class_name", class_name: "class_name", "class name": "class_name", grade: "class_name",
  school: "school_name", school_name: "school_name", "school name": "school_name", college: "school_name",
  dob: "dob", "date of birth": "dob", birthday: "dob",
  "student id": "std_id", std_id: "std_id", id: "std_id", "roll no": "std_id",
  programme: "programme", program: "programme", "programme code": "programme",
  batch: "batch", "batch code": "batch", "batch name": "batch",
  guardian: "guardian_name", "guardian name": "guardian_name", "parent name": "guardian_name", "guardian mobile": "guardian_mobile", "parent mobile": "guardian_mobile", "parent phone": "guardian_mobile",
  password: "password", role: "user_role", user_role: "user_role",
};
/** First row = headers (any common spelling). Returns objects keyed by our field names. */
export function csvToUsers(text: string) {
  const rows = parseCsv(text); if (rows.length < 2) return { users: [] as Record<string, string>[], unknown: [] as string[] };
  const map = rows[0].map((h) => ALIASES[h.trim().toLowerCase()] ?? "");
  const unknown = rows[0].filter((_, i) => !map[i]).map((h) => h.trim()).filter(Boolean);
  const users = rows.slice(1).map((r) => Object.fromEntries(map.flatMap((k, i) => (k ? [[k, (r[i] ?? "").trim()]] : []))));
  return { users, unknown };
}
export const USER_CSV_TEMPLATE = "name,email,mobile,class,school,dob,student id,programme,batch,guardian name,guardian mobile,password,role\nAsha K,asha@example.com,9876543210,JEE Main,ABC School,15/08/2008,,JEE,JEE-2627-A,Kumar R,9876500000,,student\n";

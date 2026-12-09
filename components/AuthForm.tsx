"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const CLASSES = ["Class 6","Class 7","Class 8","Class 9 - CBSE","Class 9 - State Board","Class 9 - ICSE","Class 10 - CBSE","Class 10 - State Board","Class 10 - ICSE","Class 11 - CBSE (PCM)","Class 11 - CBSE (PCB)","Class 11 - CBSE (Commerce)","Class 11 - State Board","Class 12 - CBSE (PCM)","Class 12 - CBSE (PCB)","Class 12 - CBSE (Commerce)","Class 12 - State Board","JEE Foundation","JEE Main","JEE Advanced","NEET Foundation","NEET UG","JEE Dropper","NEET Dropper","Engineering","Diploma","B.Sc","BCA","B.Com"];

async function post(url: string, body: object) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return res.json() as Promise<{ success: boolean; message?: string; role?: string }>;
}

export default function AuthForm({ initialMode = "login" }: { initialMode?: "login" | "register" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    try {
      const r = await post(mode === "login" ? "/api/auth/login" : "/api/auth/register", data);
      if (!r.success) return setMsg({ type: "error", text: r.message ?? "Something went wrong" });
      if (mode === "login") { router.push(r.role && r.role !== "student" ? "/admin" : "/dashboard"); router.refresh(); }
      else { setMode("login"); setMsg({ type: "ok", text: r.message ?? "Registered! Please log in." }); }
    } catch {
      setMsg({ type: "error", text: "Network error. Please try again." });
    } finally { setBusy(false); }
  }

  const Field = ({ name, label, type = "text", required = true, placeholder }: { name: string; label: string; type?: string; required?: boolean; placeholder?: string }) => (
    <div><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} required={required} placeholder={placeholder} /></div>
  );

  return (
    <div className="card p-7">
      <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {(["login", "register"] as const).map((m) => (
          <button key={m} type="button" onClick={() => { setMode(m); setMsg(null); }}
            className={`rounded-lg py-2 transition ${mode === m ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`}>
            {m === "login" ? "Log in" : "Register"}
          </button>
        ))}
      </div>

      <form key={mode} onSubmit={onSubmit} className="space-y-4">
        {mode === "login" ? (
          <>
            <Field name="identifier" label="Email or Student ID" placeholder="you@example.com" />
            <Field name="password" label="Password" type="password" />
          </>
        ) : (
          <>
            <Field name="name" label="Full name" />
            <div className="grid grid-cols-2 gap-3">
              <Field name="email_id" label="Email" type="email" />
              <Field name="mobile" label="Mobile" type="tel" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field name="dob" label="Date of birth" type="date" required={false} />
              <Field name="std_id" label="Student ID" required={false} placeholder="leave blank to auto-generate" />
            </div>
            <div>
              <label htmlFor="class_name">Class / Programme</label>
              <select id="class_name" name="class_name" required defaultValue="">
                <option value="" disabled>Select…</option>
                {CLASSES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <Field name="school_name" label="School / College" />
            <Field name="school_venue" label="Venue / Centre" required={false} />
            <Field name="password" label="Password (min 6)" type="password" />
          </>
        )}

        {msg && (
          <p role="alert" className={`rounded-lg px-3 py-2 text-sm ${msg.type === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{msg.text}</p>
        )}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
      </form>
    </div>
  );
}

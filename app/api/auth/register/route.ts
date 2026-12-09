import { hasura } from "@/lib/hasura";
import { hashPassword } from "@/lib/password";
import { programmeIdFor } from "@/lib/programme";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

function toIsoDate(input?: string): string | null | undefined {
  if (!input) return null;
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})[\/-](\d{2})[\/-](\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined; // undefined = invalid
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const { name, email_id, mobile, class_name, school_name, password } = b;
  if (![name, email_id, mobile, class_name, school_name, password].every((v) => typeof v === "string" && v.trim()))
    return fail("Please fill in all required fields");
  const email = email_id.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email address");
  if (password.length < 6) return fail("Password must be at least 6 characters");
  if (!/^[0-9+\-\s]{8,15}$/.test(mobile.trim())) return fail("Enter a valid mobile number");

  const dob = toIsoDate(b.dob);
  if (dob === undefined) return fail("Date of birth must be DD/MM/YYYY or YYYY-MM-DD");

  try {
    const stdId = b.std_id?.trim() || null;
    const dup = await hasura<{ user_student: unknown[] }>(
      `query($e:String!,$s:String){ user_student(where:{_or:[{email_id:{_ilike:$e}}${stdId ? ",{std_id:{_eq:$s}}" : ""}]}, limit:1){ user_id } }`,
      { e: email.replace(/[%_]/g, "\\$&"), s: stdId });
    if (dup.user_student.length) return fail("An account with this email or student ID already exists");

    const o: Record<string, unknown> = {
      name: name.trim(), email_id: email, mobile: mobile.trim(), class_name, school_name: school_name.trim(),
      password: hashPassword(password), dob, programme_id: await programmeIdFor(class_name), school_venue: b.school_venue?.trim() || null,
      user_role: "student", active_status: true,
    };
    if (stdId) o.std_id = stdId;            // blank → the database generates one (UNIC261001 …)
    const d = await hasura<{ insert_user_student_one: { std_id: string } }>(
      `mutation($o: user_student_insert_input!){ insert_user_student_one(object:$o){ std_id } }`, { o });
    return ok({ message: `Registration successful. Your student ID is ${d.insert_user_student_one.std_id}. You can log in with your email or this ID.` });
  } catch (e) {
    console.error("register", e);
    return fail("Registration failed. Please try again.", 500);
  }
}

import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { getExam } from "@/lib/exams";
import { fail, ok, safe } from "@/lib/api";

export const dynamic = "force-dynamic";

const MIMES = ["image/jpeg", "image/png", "image/webp"];
const MAX_B64 = 4_000_000; // ~3 MB image — stays under the serverless request limit

/** Upload ONE question image (base64). Returns its image_id; the paper PUT then links it to a question. */
export const POST = (req: Request, { params }: { params: { module: string } }) => safe(async () => {
  const g = await guard("admin"); if (g.error) return g.error;
  if (!(await getExam(params.module))) return fail("Exam not found", 404);
  const { data, mime } = await req.json().catch(() => ({}));
  const b64 = String(data ?? "").replace(/^data:[^,]+,/, "");
  if (!MIMES.includes(mime)) return fail("Only JPEG, PNG or WebP images are allowed");
  if (!b64 || b64.length > MAX_B64 || !/^[A-Za-z0-9+/=\s]+$/.test(b64)) return fail("The image is empty, invalid or too large (max about 3 MB)");
  const d = await hasura<{ insert_exam_images_one: { image_id: number } }>(
    `mutation($o:exam_images_insert_input!){ insert_exam_images_one(object:$o){ image_id } }`, { o: { exam_module: params.module, mime, data: b64.replace(/\s/g, "") } });
  return ok({ image_id: d.insert_exam_images_one.image_id });
});

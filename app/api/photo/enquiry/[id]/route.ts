import { hasura } from "@/lib/hasura";
import { guard } from "@/lib/auth";
import { photoBytes } from "@/lib/photo";
import { fail } from "@/lib/api";

export const dynamic = "force-dynamic";

/** An enquiry's photo as an image (admin and office staff). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const g = await guard("admin", "staff"); if (g.error) return g.error;
  const id = Number(params.id); if (!id) return fail("Not found", 404);
  const d = await hasura<{ enquiries_by_pk: { photo: string | null } | null }>(`query($id:Int!){ enquiries_by_pk(enquiry_id:$id){ photo } }`, { id });
  const p = d.enquiries_by_pk?.photo; if (!p) return fail("No photo", 404);
  return new Response(photoBytes(p), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400" } });
}

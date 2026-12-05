import { dbQuery } from "@/lib/db";
import { isServiceUuid } from "@/lib/maintenance-details";
import { requireUserId } from "@/lib/session";

export async function GET(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  const version = params.get("v");
  if (!isServiceUuid(id) || !isServiceUuid(version)) return new Response(null, { status: 404 });
  const { rows: [part] } = await dbQuery<{ photo: Buffer }>(
    "SELECT manual_photo AS photo FROM parts WHERE id=$1 AND user_id=$2 AND manual_photo_version=$3",
    [id, userId, version],
  );
  if (!part) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(part.photo), { headers: {
    "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}

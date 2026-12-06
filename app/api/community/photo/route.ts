import { dbQuery } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { communityError, communityMember } from "@/lib/community-server";

export async function GET(request: Request) {
  if (!(await communityMember())) return communityError("Entre para ver a foto.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Publicação inválida.", 400);
  const { rows } = await dbQuery<{ photo: Buffer }>("SELECT photo FROM community_posts WHERE id=$1 AND photo IS NOT NULL AND hidden_at IS NULL", [id]);
  const image = rows[0]?.photo;
  if (!image) return communityError("Foto indisponível.", 404);
  return new Response(new Uint8Array(image), {
    headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" },
  });
}

import { dbQuery } from "@/lib/db";
import { isCommunityId, type CommunityPart } from "@/lib/community";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para salvar a peça.", 401);
  const body = await request.json().catch(() => null);
  if (!isCommunityId(body?.postId)) return communityError("Publicação inválida.", 400);
  const { rows: [source] } = await dbQuery<{ part: CommunityPart }>(
    "SELECT recommended_part AS part FROM community_posts WHERE id=$1 AND hidden_at IS NULL AND recommended_part IS NOT NULL AND user_id<>$2",
    [body.postId, member.id],
  );
  if (!source) return communityError("Peça indisponível.", 404);
  const languageError = insultError({ "o nome da peça": source.part.name, "o nome da loja ou da pessoa": source.part.store });
  if (languageError) return languageError;
  const { rows } = await dbQuery<{ id: string }>(
    `INSERT INTO parts (user_id,name,url,price,store,image_url,notes,price_source,owned,price_recorded,source_community_post_id)
     SELECT $1, recommended_part->>'name', COALESCE(recommended_part->>'url',''),
       (recommended_part->>'price')::numeric, recommended_part->>'store','', '', 'manual', FALSE, TRUE, id
     FROM community_posts WHERE id=$2 AND hidden_at IS NULL AND recommended_part IS NOT NULL AND user_id<>$1
     ON CONFLICT (user_id, source_community_post_id) WHERE source_community_post_id IS NOT NULL DO NOTHING
     RETURNING id`, [member.id, body.postId],
  );
  if (rows[0]) return communityJson({ id: rows[0].id }, 201);
  const existing = await dbQuery<{ id: string }>("SELECT id FROM parts WHERE user_id=$1 AND source_community_post_id=$2", [member.id, body.postId]);
  return existing.rows[0] ? communityJson({ id: existing.rows[0].id }) : communityError("Peça indisponível.", 404);
}

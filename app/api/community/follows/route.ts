import { dbQuery } from "@/lib/db";
import { isCommunityId, type CommunityFollow } from "@/lib/community";
import { communityError, communityJson, communityMember, visibleCommunityName } from "@/lib/community-server";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar quem você segue.", 401);
  const { rows } = await dbQuery<CommunityFollow>(
    `SELECT f.id, COALESCE(p.name,cp.name,f.author_name) AS name,
       CASE WHEN f.page_id IS NULL THEN 'person' ELSE 'page' END AS kind,
       CASE WHEN f.page_id IS NULL THEN COALESCE(cp.mode,'personal') ELSE 'page' END AS "identityMode"
     FROM community_follows f
     LEFT JOIN community_pages p ON p.id=f.page_id
     LEFT JOIN community_profiles cp ON cp.user_id=f.author_user_id
     WHERE f.follower_user_id=$1 ORDER BY lower(COALESCE(p.name,cp.name,f.author_name)), f.id`,
    [member.id],
  );
  return communityJson({ items: rows.map(item => ({ ...item, name: visibleCommunityName(item.name) })) });
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para seguir na comunidade.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const body = await request.json().catch(() => null);
  if (!isCommunityId(body?.postId)) return communityError("Publicação inválida.", 400);
  const { rows: [follow] } = await dbQuery<{ id: string }>(
    `INSERT INTO community_follows (follower_user_id, author_user_id, page_id, author_name)
     SELECT $1, CASE WHEN p.page_id IS NULL THEN p.user_id END, p.page_id, COALESCE(pg.name,cp.name,p.author_name)
     FROM community_posts p LEFT JOIN community_pages pg ON pg.id=p.page_id
     LEFT JOIN community_profiles cp ON cp.user_id=p.user_id AND p.page_id IS NULL
     WHERE p.id=$2 AND p.hidden_at IS NULL AND p.user_id<>$1
     ON CONFLICT (follower_user_id, author_user_id, page_id)
       DO UPDATE SET author_name=EXCLUDED.author_name
     RETURNING id`,
    [member.id, body.postId],
  );
  return follow ? communityJson(follow) : communityError("Autor indisponível para seguir.", 404);
}

export async function DELETE(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para alterar quem você segue.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Ação inválida.", 400);
  await dbQuery("DELETE FROM community_follows WHERE id=$1 AND follower_user_id=$2", [id, member.id]);
  return communityJson({ ok: true });
}

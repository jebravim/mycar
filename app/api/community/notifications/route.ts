import { communityError, communityJson, communityMember, visibleCommunityMessage } from "@/lib/community-server";
import { isCommunityId, type CommunityReplyNotice } from "@/lib/community";
import { dbQuery } from "@/lib/db";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para ver seus avisos.", 401);
  const { rows } = await dbQuery<CommunityReplyNotice & { unread: number }>(
    `SELECT c.id AS "commentId", c.post_id AS "postId", COALESCE(cp.name,c.author_name) AS author,
       c.body, n.created_at AS "createdAt", n.read_at IS NOT NULL AS read,
       count(*) FILTER (WHERE n.read_at IS NULL) OVER ()::int AS unread
     FROM community_reply_notices n JOIN community_comments c ON c.id=n.comment_id
     JOIN community_posts p ON p.id=c.post_id
     LEFT JOIN community_profiles cp ON cp.user_id=c.user_id
     WHERE n.recipient_id=$1 AND c.hidden_at IS NULL AND p.hidden_at IS NULL ORDER BY n.created_at DESC,n.comment_id DESC LIMIT 25`, [member.id],
  );
  const items = rows.map(({ unread: _, ...notice }) => {
    const visible = visibleCommunityMessage(notice);
    return { ...visible, body: visible.body.slice(0, 160) };
  });
  return communityJson({ items, unread: rows[0]?.unread ?? 0 });
}

export async function PATCH(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para atualizar seus avisos.", 401);
  const body = await request.json().catch(() => null);
  const all = body?.all === true;
  if (!all && !isCommunityId(body?.commentId)) return communityError("Aviso inválido.", 400);
  const commentId = all ? null : body.commentId;
  await dbQuery(
    `UPDATE community_reply_notices SET read_at=now() WHERE recipient_id=$1 AND read_at IS NULL
       AND ($2::uuid IS NULL OR comment_id=$2)`, [member.id, commentId],
  );
  return communityJson({ ok: true });
}

import { after } from "next/server";
import { dbQuery } from "@/lib/db";
import { isCommunityId, type CommunityComment } from "@/lib/community";
import { communityError, communityJson, communityMember, communityPage, parseCommunityCursor, visibleCommunityMessage } from "@/lib/community-server";
import { sendCommunityReplyPush } from "@/lib/community-reply-push";
import { insultError } from "@/lib/content-language";

const pageSize = 20;
const commentColumns = `c.id, COALESCE(cp.name,c.author_name) AS author, c.body, c.user_id=$2 AS own,
  COALESCE(cp.mode='professional',false) AS professional,
  to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"`;

export async function GET(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para ler os comentários.", 401);
  const params = new URL(request.url).searchParams;
  const postId = params.get("post");
  const focusedId = params.get("focus");
  const cursor = parseCommunityCursor(params.get("after"));
  if (!isCommunityId(postId) || (focusedId !== null && !isCommunityId(focusedId)) || !cursor) {
    return communityError("Publicação inválida.", 400);
  }
  const { rows: [post] } = await dbQuery<{ acceptedId: string | null }>(
    `SELECT (SELECT id FROM community_comments WHERE id=p.accepted_comment_id AND hidden_at IS NULL) AS "acceptedId"
     FROM community_posts p WHERE p.id=$1 AND p.hidden_at IS NULL`, [postId],
  );
  if (!post) return communityError("Publicação indisponível.", 404);
  const pinnedIds = cursor.id ? [] : [post.acceptedId, focusedId].filter(isCommunityId);
  const [comments, pinned] = await Promise.all([
    dbQuery<CommunityComment>(
      `SELECT ${commentColumns} FROM community_comments c LEFT JOIN community_profiles cp ON cp.user_id=c.user_id
       WHERE c.post_id=$1 AND c.hidden_at IS NULL AND ($3::timestamptz IS NULL OR (c.created_at,c.id)<($3::timestamptz,$4::uuid))
       ORDER BY c.created_at DESC, c.id DESC LIMIT $5`, [postId, member.id, cursor.time, cursor.id, pageSize + 1],
    ),
    pinnedIds.length > 0 ? dbQuery<CommunityComment>(
      `SELECT ${commentColumns} FROM community_comments c LEFT JOIN community_profiles cp ON cp.user_id=c.user_id
       WHERE c.post_id=$1 AND c.hidden_at IS NULL AND c.id=ANY($3::uuid[])`,
      [postId, member.id, pinnedIds],
    ) : null,
  ]);
  const pinnedRows = pinned?.rows.map(visibleCommunityMessage) ?? [];
  return communityJson({ ...communityPage(comments.rows.map(visibleCommunityMessage), pageSize), pinned: pinnedRows, acceptedId: post.acceptedId });
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para comentar.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const input = await request.json().catch(() => null);
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  if (!isCommunityId(input?.id) || !isCommunityId(input?.postId) || !body || body.length > 600 || body.includes("\u0000")) {
    return communityError("Escreva um comentário de até 600 caracteres.", 400);
  }
  const languageError = insultError({ "seu comentário": body });
  if (languageError) return languageError;
  const { rows } = await dbQuery<CommunityComment & { recipient: string | null }>(
    `WITH comment AS (
       INSERT INTO community_comments (id,post_id,user_id,author_name,body)
       SELECT $5,id,$2,COALESCE((SELECT name FROM community_profiles WHERE user_id=$2),$3),$4
       FROM community_posts WHERE id=$1 AND hidden_at IS NULL
       ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id
       WHERE community_comments.user_id=EXCLUDED.user_id AND community_comments.post_id=EXCLUDED.post_id AND community_comments.hidden_at IS NULL
       RETURNING id,post_id,user_id,author_name,body,created_at
     ), notice AS (
       INSERT INTO community_reply_notices (recipient_id,comment_id)
       SELECT p.user_id,c.id FROM community_posts p JOIN comment c ON c.post_id=p.id WHERE p.user_id<>c.user_id
       ON CONFLICT (comment_id) DO NOTHING RETURNING recipient_id
     )
     SELECT ${commentColumns}, notice.recipient_id AS recipient
     FROM comment c LEFT JOIN community_profiles cp ON cp.user_id=c.user_id LEFT JOIN notice ON TRUE`,
    [input.postId, member.id, member.name, body, input.id],
  );
  if (!rows[0]) return communityError("Publicação indisponível.", 404);
  const { recipient, ...comment } = rows[0];
  if (recipient) after(() => sendCommunityReplyPush(recipient, { postId: input.postId, commentId: comment.id }));
  return communityJson(visibleCommunityMessage(comment), 201);
}

export async function PATCH(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para atualizar a resposta.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const input = await request.json().catch(() => null);
  if (!isCommunityId(input?.postId) || (input?.commentId !== null && !isCommunityId(input?.commentId))) {
    return communityError("Resposta inválida.", 400);
  }
  const { rows } = await dbQuery<{ acceptedId: string | null }>(
    `UPDATE community_posts p SET accepted_comment_id=$3
     WHERE p.id=$1 AND p.user_id=$2 AND p.topic='duvidas' AND p.hidden_at IS NULL
       AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM community_comments c WHERE c.id=$3 AND c.post_id=p.id AND c.hidden_at IS NULL))
     RETURNING accepted_comment_id AS "acceptedId"`,
    [input.postId, member.id, input.commentId],
  );
  return rows[0] ? communityJson(rows[0]) : communityError("Resposta indisponível.", 404);
}

export async function DELETE(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Comentário inválido.", 400);
  const result = await dbQuery("DELETE FROM community_comments WHERE id=$1 AND user_id=$2", [id, member.id]);
  return result.rowCount ? communityJson({ ok: true }) : communityError("Comentário indisponível.", 404);
}

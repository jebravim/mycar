import { dbQuery } from "@/lib/db";
import { isCommunityId, type CommunityComment } from "@/lib/community";
import { communityError, communityJson, communityMember, communityPage, communityPostExists, parseCommunityCursor } from "@/lib/community-server";

const pageSize = 20;

export async function GET(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para ler os comentários.", 401);
  const params = new URL(request.url).searchParams;
  const postId = params.get("post");
  const cursor = parseCommunityCursor(params.get("after"));
  if (!isCommunityId(postId) || !cursor) return communityError("Publicação inválida.", 400);
  if (!(await communityPostExists(postId))) return communityError("Publicação indisponível.", 404);
  const { rows } = await dbQuery<CommunityComment>(
    `SELECT id, author_name AS author, body, user_id=$2 AS own,
       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"
     FROM community_comments WHERE post_id=$1
       AND ($3::timestamptz IS NULL OR (created_at,id)<($3::timestamptz,$4::uuid))
     ORDER BY created_at DESC, id DESC LIMIT $5`, [postId, member.id, cursor.time, cursor.id, pageSize + 1],
  );
  return communityJson(communityPage(rows, pageSize));
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para comentar.", 401);
  const input = await request.json().catch(() => null);
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  if (!isCommunityId(input?.id) || !isCommunityId(input?.postId) || !body || body.length > 600 || body.includes("\u0000")) {
    return communityError("Escreva um comentário de até 600 caracteres.", 400);
  }
  const { rows } = await dbQuery<CommunityComment>(
    `INSERT INTO community_comments (id,post_id,user_id,author_name,body)
     SELECT $5,id,$2,$3,$4 FROM community_posts WHERE id=$1
     ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id
     WHERE community_comments.user_id=EXCLUDED.user_id AND community_comments.post_id=EXCLUDED.post_id
     RETURNING id,author_name AS author,body,TRUE AS own,
       to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt"`,
    [input.postId, member.id, member.name, body, input.id],
  );
  return rows[0] ? communityJson(rows[0], 201) : communityError("Publicação indisponível.", 404);
}

export async function DELETE(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Comentário inválido.", 400);
  const result = await dbQuery("DELETE FROM community_comments WHERE id=$1 AND user_id=$2", [id, member.id]);
  return result.rowCount ? communityJson({ ok: true }) : communityError("Comentário indisponível.", 404);
}

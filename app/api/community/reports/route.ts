
import { dbQuery } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { isReportCategory } from "@/lib/moderation-reports";

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para enviar uma denúncia.", 401);
  const input = await request.json().catch(() => null);
  const type = input?.type;
  const category = input?.category ?? null;
  if (category !== null && !isReportCategory(category)) return communityError("Escolha um tipo de denúncia válido.", 400);
  const reason = typeof input?.reason === "string" ? input.reason.trim() : "";
  if ((type !== "post" && type !== "comment") || !isCommunityId(input?.id)
    || reason.length < 3 || reason.length > 300 || reason.includes("\u0000")) {
    return communityError("Explique o motivo da denúncia em até 300 caracteres.", 400);
  }
  const target = type === "post"
    ? "SELECT id,user_id FROM community_posts WHERE id=$3 AND hidden_at IS NULL"
    : `SELECT c.id,c.user_id FROM community_comments c JOIN community_posts p ON p.id=c.post_id
       WHERE c.id=$3 AND c.hidden_at IS NULL AND p.hidden_at IS NULL`;
  const { rows: [result] } = await dbQuery<{ available: boolean; added: boolean }>(
    `WITH target AS (${target}), report AS (
       INSERT INTO mycar_moderation_reports (reporter_id,target_type,target_id,target_user_id,reason,category)
       SELECT $1::uuid,$2,id,user_id::uuid,$4,$5 FROM target WHERE user_id<>$1::uuid::text
       ON CONFLICT (reporter_id,target_type,target_id) DO NOTHING RETURNING id
     ) SELECT EXISTS(SELECT 1 FROM target WHERE user_id<>$1::uuid::text) AS available, EXISTS(SELECT 1 FROM report) AS added`,
    [member.id, type, input.id, reason, category],
  );
  if (!result.available) return communityError("O conteúdo não está disponível para denúncia.", 404);
  return communityJson({ sent: true, alreadyReported: !result.added });
}

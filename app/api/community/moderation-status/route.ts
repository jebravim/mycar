
import { dbQuery } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { communityError, communityJson, communityMember } from "@/lib/community-server";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const { rows } = await dbQuery(
    `SELECT id,action,reason,created_at AS "createdAt",expires_at AS "expiresAt"
     FROM mycar_moderation_log
     WHERE target_user_id=$1 AND seen_at IS NULL AND action IN ('warn','suspend')
     ORDER BY created_at DESC,id DESC LIMIT 10`, [member.id],
  );
  return communityJson({ alerts: rows, suspendedUntil: member.suspendedUntil });
}

export async function PATCH(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const input = await request.json().catch(() => null);
  if (!isCommunityId(input?.id)) return communityError("Aviso inválido.", 400);
  await dbQuery(
    `UPDATE mycar_moderation_log SET seen_at=now()
     WHERE id=$1 AND target_user_id=$2 AND seen_at IS NULL AND action IN ('warn','suspend')`,
    [input.id, member.id],
  );
  return communityJson({ ok: true });
}

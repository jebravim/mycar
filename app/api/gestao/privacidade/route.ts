import { isCommunityId } from "@/lib/community";
import { dbQuery } from "@/lib/db";
import { privateJsonRequest } from "@/lib/privacy-server";
import { staffAccess, staffJson, staffUnlocked, validStaffOrigin } from "@/lib/staff";

export async function GET(request: Request) {
  const actor = await staffAccess();
  if (actor?.staffRole !== "owner") return staffJson({ error: "Área reservada ao responsável." }, 403);
  if (!await staffUnlocked(actor)) return staffJson({ error: "Confirme sua chave de acesso.", code: "PASSKEY_REQUIRED" }, 403);
  const closed = new URL(request.url).searchParams.get("status") === "completed";
  const { rows } = await dbQuery(
    `SELECT r.id,r.kind,r.detail,r.status,r.response,r.created_at AS "createdAt",r.updated_at AS "updatedAt",
       u.name,u.email
     FROM mycar_privacy_requests r LEFT JOIN neon_auth."user" u ON u.id=r.user_id
     WHERE (r.status='completed')=$1
     ORDER BY CASE WHEN $1 THEN r.updated_at END DESC, r.created_at, r.id LIMIT 100`, [closed],
  );
  return staffJson({ requests: rows });
}

export async function POST(request: Request) {
  if (!privateJsonRequest(request) || !validStaffOrigin(request)) return staffJson({ error: "Solicitação inválida." }, 403);
  const actor = await staffAccess();
  if (actor?.staffRole !== "owner") return staffJson({ error: "Área reservada ao responsável." }, 403);
  if (!await staffUnlocked(actor)) return staffJson({ error: "Confirme sua chave de acesso.", code: "PASSKEY_REQUIRED" }, 403);
  const input = await request.json().catch(() => null);
  const response = typeof input?.response === "string" ? input.response.trim() : "";
  if (!isCommunityId(input?.id) || !["in_progress", "completed"].includes(input?.status)
    || (input.status === "completed" && (response.length < 3 || response.length > 2000 || response.includes("\u0000")))) {
    return staffJson({ error: "Para concluir, informe a resposta ao usuário em até 2.000 caracteres." }, 422);
  }

  const updated = await dbQuery(
    `WITH changed AS (
       UPDATE mycar_privacy_requests r SET status=$2,response=$3,updated_at=now()
       WHERE r.id=$1 AND r.status<>'completed' AND r.status<>$2
         AND EXISTS (SELECT 1 FROM mycar_staff s JOIN mycar_staff_unlocks k ON k.user_id=s.user_id
           JOIN neon_auth."session" a ON a.id=k.session_id AND a."expiresAt">now()
           WHERE s.user_id=$4 AND s.role='owner' AND k.session_id=$5 AND k.expires_at>now())
       RETURNING r.id
     )
     INSERT INTO mycar_privacy_request_events (request_id,actor_id,status)
     SELECT id,$4,$2 FROM changed RETURNING request_id`,
    [input.id, input.status, input.status === "completed" ? response : null, actor.id, actor.sessionId],
  );
  return updated.rowCount ? staffJson({ updated: true }) : staffJson({ error: "O pedido ou a sessão mudou. Atualize a página." }, 409);
}

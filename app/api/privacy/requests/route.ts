import { dbQuery } from "@/lib/db";
import { privacyRequestKinds, type PrivacyRequest } from "@/lib/privacy";
import { privateJsonRequest, privacyJson } from "@/lib/privacy-server";
import { accountSession } from "@/lib/session";

export async function GET() {
  const account = await accountSession({ allowPendingLegal: true });
  if (account.status !== "active" || !account.verified) return privacyJson({ error: "Entre com seu e-mail confirmado." }, 401);
  const { rows } = await dbQuery<PrivacyRequest>(
    `SELECT id,kind,detail,status,response,created_at AS "createdAt",updated_at AS "updatedAt"
     FROM mycar_privacy_requests WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50`, [account.id],
  );
  return privacyJson({ requests: rows });
}

export async function POST(request: Request) {
  if (!privateJsonRequest(request)) return privacyJson({ error: "Solicitação inválida." }, 403);
  const account = await accountSession({ allowPendingLegal: true });
  if (account.status !== "active" || !account.verified) return privacyJson({ error: "Entre com seu e-mail confirmado." }, 401);
  const input = await request.json().catch(() => null);
  const kind = input?.kind;
  const detail = typeof input?.detail === "string" ? input.detail.trim() : "";
  if (typeof kind !== "string" || !Object.hasOwn(privacyRequestKinds, kind) || detail.length > 1200 || detail.includes("\u0000")) {
    return privacyJson({ error: "Escolha o tipo de solicitação e use até 1.200 caracteres." }, 422);
  }

  const { rows: [created] } = await dbQuery<PrivacyRequest>(
    `INSERT INTO mycar_privacy_requests (user_id,kind,detail) VALUES ($1,$2,$3)
     ON CONFLICT (user_id,kind) WHERE status IN ('pending','in_progress') DO NOTHING
     RETURNING id,kind,detail,status,response,created_at AS "createdAt",updated_at AS "updatedAt"`,
    [account.id, kind, detail],
  );
  return created ? privacyJson({ request: created }, 201)
    : privacyJson({ error: "Já existe um pedido deste tipo em andamento. Acompanhe-o pelo protocolo." }, 409);
}

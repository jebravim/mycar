
import { dbQuery, pool } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { staffAccess, staffJson, staffSetupCode, staffUnlocked, validStaffOrigin } from "@/lib/staff";

const ownerActions = new Set(["ban", "unban", "invite", "remove-moderator"]);
const accountActions = new Set(["warn", "suspend", "lift-suspension", ...ownerActions]);
const contentActions = new Set(["hide", "restore"]);

export async function GET(request: Request) {
  const actor = await staffAccess();
  if (!actor) return staffJson({ error: "Acesso reservado à equipe." }, 403);
  if (!await staffUnlocked(actor)) return staffJson({ error: "Confirme sua chave de acesso.", code: "PASSKEY_REQUIRED" }, 403);
  const params = new URL(request.url).searchParams;
  const search = (params.get("q") ?? "").trim();
  const userId = params.get("user");
  const auditBefore = params.get("auditBefore");
  if ((userId !== null && !isCommunityId(userId)) || (auditBefore !== null && !isCommunityId(auditBefore))
    || search.length > 160 || search.includes("\u0000")) return staffJson({ error: "Busca inválida." }, 400);
  const owner = actor.staffRole === "owner";

  const [reports, accounts, audit] = await Promise.all([
    params.get("includeReports") === "0" ? null : dbQuery(
      `SELECT r.id,r.target_type AS "targetType",r.target_id AS "targetId",r.target_user_id AS "userId",
         r.created_at AS "createdAt",r.reason,r.resolved_at AS "resolvedAt",COALESCE(u.name,'Conta removida') AS author,
         COALESCE(p.body,c.body) AS body,COALESCE(p.hidden_at,c.hidden_at) IS NOT NULL AS hidden
       FROM mycar_moderation_reports r
       LEFT JOIN neon_auth."user" u ON u.id=r.target_user_id
       LEFT JOIN community_posts p ON r.target_type='post' AND p.id=r.target_id
       LEFT JOIN community_comments c ON r.target_type='comment' AND c.id=r.target_id
       WHERE $1::boolean OR r.resolved_at IS NULL
       ORDER BY r.resolved_at IS NOT NULL,r.created_at DESC,r.id DESC LIMIT 100`, [owner],
    ),
    dbQuery(
      `SELECT u.id,u.name,CASE WHEN $2 THEN u.email END AS email,u."emailVerified" AS verified,
         s.role,COALESCE(r.banned,false) AS banned,
         CASE WHEN r.suspended_until>now() THEN r.suspended_until END AS "suspendedUntil"
       FROM neon_auth."user" u
       LEFT JOIN mycar_staff s ON s.user_id=u.id LEFT JOIN mycar_account_restrictions r ON r.user_id=u.id
       WHERE ($2 OR s.role IS NULL)
         AND ($3::uuid IS NULL OR u.id=$3)
         AND ($1='' OR strpos(lower(u.name),lower($1))>0 OR ($2 AND strpos(lower(u.email),lower($1))>0))
       ORDER BY s.role IS NULL,u."createdAt" DESC,u.id DESC LIMIT 40`, [search, owner, userId],
    ),
    owner ? dbQuery<{ id: string }>(
      `SELECT l.id,l.action,l.reason,l.target_type AS "targetType",l.target_id AS "targetId",l.created_at AS "createdAt",
         l.expires_at AS "expiresAt", COALESCE(a.name,l.actor_id::text) AS actor,
         COALESCE(t.name,l.target_user_id::text) AS target
       FROM mycar_moderation_log l
       LEFT JOIN neon_auth."user" a ON a.id=l.actor_id
       LEFT JOIN neon_auth."user" t ON t.id=l.target_user_id
       WHERE $1::uuid IS NULL OR (l.created_at,l.id)<(
         SELECT after_event.created_at,after_event.id FROM mycar_moderation_log after_event WHERE after_event.id=$1
       )
       ORDER BY l.created_at DESC,l.id DESC LIMIT 51`, [auditBefore],
    ) : null,
  ]);
  const history = audit?.rows.slice(0, 50) ?? [];
  return staffJson({
    reports: reports?.rows ?? [], accounts: accounts.rows, audit: history,
    auditNext: audit && audit.rows.length > 50 ? history.at(-1)?.id : null,
  });
}

export async function POST(request: Request) {
  if (!validStaffOrigin(request)) return staffJson({ error: "Abra a Gestão pelo endereço oficial do MyCar." }, 403);
  const actor = await staffAccess();
  if (!actor) return staffJson({ error: "Acesso reservado à equipe." }, 403);
  const input = await request.json().catch(() => null);
  const action = input?.action;
  const id = input?.id;
  const targetType = input?.targetType;
  const reason = typeof input?.reason === "string" ? input.reason.trim() : "";
  const days = input?.days;
  if (typeof action !== "string" || !isCommunityId(id) || reason.length < 3 || reason.length > 300 || reason.includes("\u0000")) {
    return staffJson({ error: "Informe o motivo da ação em até 300 caracteres." }, 400);
  }
  if (action === "suspend" && (!Number.isInteger(days) || days < 1 || days > 90)) {
    return staffJson({ error: "Escolha uma suspensão de 1 a 90 dias." }, 400);
  }
  if (!((accountActions.has(action) && targetType === "account")
    || (contentActions.has(action) && (targetType === "post" || targetType === "comment"))
    || (action === "resolve" && targetType === "report"))) {
    return staffJson({ error: "Ação inválida." }, 400);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize moderation writes so that acting on an account and changing its staff role cannot race.
    await client.query("SELECT pg_advisory_xact_lock(831055671)");
    const { rows: [current] } = await client.query<{ role: string }>(
      `SELECT t.role FROM mycar_staff t
       JOIN mycar_staff_unlocks k ON k.user_id=t.user_id AND k.session_id=$2 AND k.expires_at>now()
       JOIN neon_auth."session" s ON s.id=k.session_id AND s."userId"=t.user_id AND s."expiresAt">now()
       JOIN neon_auth."user" u ON u.id=t.user_id AND u."emailVerified"
       WHERE t.user_id=$1`, [actor.id, actor.sessionId],
    );
    if (!current || (ownerActions.has(action) && current.role !== "owner")) {
      await client.query("ROLLBACK");
      return staffJson({ error: "Sua sessão de gestão expirou ou a ação exige acesso do dono.", code: current ? "OWNER_REQUIRED" : "PASSKEY_REQUIRED" }, 403);
    }

    let userId: string | null = null;
    let expiresAt: Date | null = null;
    let code: string | undefined;
    if (targetType === "account") {
      const { rows: [target] } = await client.query<{ role: string | null; banned: boolean | null }>(
        `SELECT t.role,r.banned FROM neon_auth."user" u LEFT JOIN mycar_staff t ON t.user_id=u.id
         LEFT JOIN mycar_account_restrictions r ON r.user_id=u.id WHERE u.id=$1`, [id],
      );
      const canRemove = action === "remove-moderator" && target?.role === "moderator";
      const canAct = target && !target.role && action !== "remove-moderator";
      if (id === actor.id || (!canRemove && !canAct) || (action === "invite" && target?.banned)) {
        await client.query("ROLLBACK");
        return staffJson({ error: "A ação não está disponível para esta conta." }, 409);
      }
      userId = id;
      if (action === "invite") {
        const setup = staffSetupCode();
        const { rows: [staff] } = await client.query<{ setup_expires_at: Date }>(
          `INSERT INTO mycar_staff (user_id,role,setup_hash,setup_expires_at)
           VALUES ($1,'moderator',$2,now()+interval '24 hours') RETURNING setup_expires_at`, [id, setup.hash],
        );
        code = setup.code;
        expiresAt = staff.setup_expires_at;
      }
      if (action === "remove-moderator") await client.query("DELETE FROM mycar_staff WHERE user_id=$1 AND role='moderator'", [id]);
      if (action === "suspend") {
        const { rows: [restriction] } = await client.query<{ suspended_until: Date }>(
          `INSERT INTO mycar_account_restrictions (user_id,suspended_until) VALUES ($1,now()+make_interval(days=>$2::int))
           ON CONFLICT (user_id) DO UPDATE SET suspended_until=EXCLUDED.suspended_until RETURNING suspended_until`, [id, days],
        );
        expiresAt = restriction.suspended_until;
      }
      if (action === "lift-suspension") {
        await client.query("UPDATE mycar_account_restrictions SET suspended_until=NULL WHERE user_id=$1", [id]);
      }
      if (action === "ban" || action === "unban") {
        await client.query(
          `INSERT INTO mycar_account_restrictions (user_id,banned,revoked_before) VALUES ($1,$2,now())
           ON CONFLICT (user_id) DO UPDATE SET banned=EXCLUDED.banned,revoked_before=EXCLUDED.revoked_before`,
          [id, action === "ban"],
        );
      }
    } else {
      const change = targetType === "report"
        ? await client.query<{ user_id: string }>(
          "UPDATE mycar_moderation_reports SET resolved_at=now() WHERE id=$1 AND resolved_at IS NULL RETURNING target_user_id AS user_id", [id],
        )
        : await client.query<{ user_id: string }>(
          `UPDATE ${targetType === "post" ? "community_posts" : "community_comments"}
           SET hidden_at=CASE WHEN $2::boolean THEN now() ELSE NULL END
           WHERE id=$1 AND (hidden_at IS NULL)=$2 RETURNING user_id`, [id, action === "hide"],
        );
      if (!change.rowCount) {
        await client.query("ROLLBACK");
        return staffJson({ error: "O conteúdo mudou ou não está mais disponível." }, 409);
      }
      userId = change.rows[0].user_id;
    }
    await client.query(
      `INSERT INTO mycar_moderation_log (actor_id,target_user_id,target_type,target_id,action,reason,expires_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`, [actor.id, userId, targetType, id, action, reason, expiresAt],
    );
    await client.query("COMMIT");
    return staffJson({ ok: true, code });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

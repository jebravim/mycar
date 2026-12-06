import { isCommunityId } from "@/lib/community";
import { dbQuery } from "@/lib/db";
import { parseReportFilters, type ModerationReport, type ReportPage } from "@/lib/moderation-reports";
import { staffAccess, staffJson, staffUnlocked } from "@/lib/staff";

const pageSize = 20;

export async function GET(request: Request) {
  const actor = await staffAccess();
  if (!actor) return staffJson({ error: "Acesso reservado à equipe." }, 403);
  if (!await staffUnlocked(actor)) return staffJson({ error: "Confirme sua chave de acesso.", code: "PASSKEY_REQUIRED" }, 403);

  const params = new URL(request.url).searchParams;
  const filters = parseReportFilters(params);
  const after = params.get("after");
  if (!filters || (after !== null && !isCommunityId(after))) {
    return staffJson({ error: "Confira os filtros e use uma data final igual ou posterior à inicial." }, 400);
  }

  const order = filters.sort === "oldest" ? "ASC" : "DESC";
  const cursorComparison = filters.sort === "oldest" ? ">" : "<";
  const { rows } = await dbQuery<ModerationReport>(
    `SELECT r.id,r.target_type AS "targetType",r.target_id AS "targetId",r.target_user_id AS "userId",
       r.created_at AS "createdAt",r.reason,r.category,r.resolved_at AS "resolvedAt",COALESCE(u.name,'Conta removida') AS author,
       COALESCE(p.body,c.body) AS body,COALESCE(p.hidden_at,c.hidden_at) IS NOT NULL AS hidden,
       state.visibility AS "contentState"
     FROM mycar_moderation_reports r
     LEFT JOIN neon_auth."user" u ON u.id=r.target_user_id
     LEFT JOIN community_posts p ON r.target_type='post' AND p.id=r.target_id
     LEFT JOIN community_comments c ON r.target_type='comment' AND c.id=r.target_id
     LEFT JOIN community_posts parent ON parent.id=c.post_id
     CROSS JOIN LATERAL (SELECT CASE
       WHEN p.id IS NULL AND c.id IS NULL THEN 'removed'
       WHEN COALESCE(p.hidden_at,c.hidden_at,parent.hidden_at) IS NOT NULL THEN 'hidden'
       ELSE 'visible' END AS visibility) state
     WHERE ($1='all' OR (r.resolved_at IS NULL)=($1='open'))
       AND ($2='' OR r.target_type=$2)
       AND ($3='' OR COALESCE(r.category,'uncategorized')=$3)
       AND ($4::date IS NULL OR r.created_at>=($4::date::timestamp AT TIME ZONE 'America/Sao_Paulo'))
       AND ($5::date IS NULL OR r.created_at<(($5::date+1)::timestamp AT TIME ZONE 'America/Sao_Paulo'))
       AND ($6='' OR state.visibility=$6)
       AND ($7='' OR strpos(lower(concat_ws(' ',u.name,r.reason,r.id::text)),lower($7))>0)
       AND ($8::uuid IS NULL OR (r.created_at,r.id)${cursorComparison}(
         SELECT cursor.created_at,cursor.id FROM mycar_moderation_reports cursor WHERE cursor.id=$8
       ))
     ORDER BY r.created_at ${order},r.id ${order} LIMIT $9`,
    [filters.status, filters.target, filters.category, filters.from || null, filters.to || null,
      filters.visibility, filters.search, after, pageSize + 1],
  );
  const items = rows.slice(0, pageSize);
  const result: ReportPage = { items, next: rows.length > pageSize ? (items.at(-1)?.id ?? null) : null };
  return staffJson(result);
}

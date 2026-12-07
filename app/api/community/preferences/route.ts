import { dbQuery } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { communityError, communityJson, communityMember, visibleCommunityName } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

async function preferences(userId: string) {
  const [models, projects] = await Promise.all([
    dbQuery(`SELECT model_key AS key,label FROM community_model_follows WHERE user_id=$1 ORDER BY label,model_key`, [userId]),
    dbQuery<{ id: string; title: string; unread: number }>(`SELECT f.project_id AS id,latest.project_title AS title,
      (SELECT count(*)::int FROM community_posts p WHERE p.project_id=f.project_id AND p.hidden_at IS NULL AND p.created_at>f.seen_at) AS unread
      FROM community_project_follows f JOIN LATERAL (
        SELECT project_title,created_at FROM community_posts WHERE project_id=f.project_id AND hidden_at IS NULL
        ORDER BY created_at DESC,id DESC LIMIT 1
      ) latest ON true WHERE f.user_id=$1 ORDER BY latest.created_at DESC,f.project_id`, [userId]),
  ]);
  return communityJson({ models: models.rows, projects: projects.rows.map(project => ({ ...project, title: visibleCommunityName(project.title) })) });
}

export async function GET() {
  const member = await communityMember();
  return member ? preferences(member.id) : communityError("Entre para acessar suas preferências.", 401);
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar suas preferências.", 401);
  const input = await request.json().catch(() => null);
  if (input?.kind === "model") {
    const label = typeof input.label === "string" ? input.label.trim().replace(/\s+/g, " ") : "";
    if (label.length < 2 || label.length > 110 || label.includes("\u0000") || typeof input.active !== "boolean") {
      return communityError("Informe a marca e o modelo.", 400);
    }
    if (input.active) {
      const error = insultError({ "o modelo do carro": label });
      if (error) return error;
      const { rows } = await dbQuery(`INSERT INTO community_model_follows (user_id,model_key,label)
        SELECT $1,k,$2 FROM (SELECT mycar_model_key($2) AS k) normalized WHERE char_length(k)>=2
        ON CONFLICT (user_id,model_key) DO UPDATE SET label=EXCLUDED.label RETURNING model_key`, [member.id, label]);
      if (!rows.length) return communityError("Informe a marca e o modelo.", 400);
    } else {
      await dbQuery("DELETE FROM community_model_follows WHERE user_id=$1 AND model_key=mycar_model_key($2)", [member.id, label]);
    }
    return preferences(member.id);
  }
  if (!isCommunityId(input?.id)) return communityError("Item indisponível.", 400);
  if (input.kind === "project-seen") {
    await dbQuery("UPDATE community_project_follows SET seen_at=now() WHERE user_id=$1 AND project_id=$2", [member.id, input.id]);
    return preferences(member.id);
  }
  if (typeof input.active !== "boolean") return communityError("Ação inválida.", 400);
  if (input.kind === "project") {
    if (input.active) {
      const { rows } = await dbQuery(`INSERT INTO community_project_follows (user_id,project_id)
        SELECT $1,p.id FROM mycar_projects p WHERE p.id=$2 AND p.user_id<>$1 AND EXISTS (
          SELECT 1 FROM community_posts c WHERE c.project_id=p.id AND c.hidden_at IS NULL
        ) ON CONFLICT (user_id,project_id) DO UPDATE SET user_id=EXCLUDED.user_id RETURNING project_id`, [member.id, input.id]);
      if (!rows.length) return communityError("Projeto indisponível.", 404);
    } else {
      await dbQuery("DELETE FROM community_project_follows WHERE user_id=$1 AND project_id=$2", [member.id, input.id]);
    }
    return preferences(member.id);
  }
  if (input.kind === "dismiss") {
    if (input.active) {
      await dbQuery(`INSERT INTO community_post_dismissals (user_id,post_id)
        SELECT $1,id FROM community_posts WHERE id=$2 AND hidden_at IS NULL AND user_id<>$1
        ON CONFLICT DO NOTHING`, [member.id, input.id]);
    } else {
      await dbQuery("DELETE FROM community_post_dismissals WHERE user_id=$1 AND post_id=$2", [member.id, input.id]);
    }
    return communityJson({ ok: true });
  }
  return communityError("Ação inválida.", 400);
}

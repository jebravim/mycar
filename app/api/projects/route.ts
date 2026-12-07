import { dbQuery } from "@/lib/db";
import { communityVehicle, isCommunityId } from "@/lib/community";
import { communityError, communityJson, communityMember, communityPhoto } from "@/lib/community-server";
import { insultError } from "@/lib/content-language";

export async function GET(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar seu projeto.", 401);
  const photoId = new URL(request.url).searchParams.get("photo");
  if (photoId !== null) {
    if (!isCommunityId(photoId)) return communityError("Foto inválida.", 400);
    const { rows } = await dbQuery<{ photo: Buffer }>(`SELECT u.photo FROM mycar_project_updates u
      JOIN mycar_projects p ON p.id=u.project_id WHERE u.id=$1 AND p.user_id=$2 AND u.photo IS NOT NULL`, [photoId, member.id]);
    return rows[0] ? new Response(new Uint8Array(rows[0].photo), { headers: {
      "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
    } }) : communityError("Foto indisponível.", 404);
  }
  const { rows: [project] } = await dbQuery<{ id: string; title: string }>("SELECT id,title FROM mycar_projects WHERE user_id=$1", [member.id]);
  if (!project) return communityJson({ project: null, updates: [], next: null });
  const before = new URL(request.url).searchParams.get("before");
  if (before !== null && !isCommunityId(before)) return communityError("Atualização inválida.", 400);
  const { rows } = await dbQuery<{ id: string }>(`SELECT u.id,u.body,u.photo IS NOT NULL AS "hasPhoto",
    u.part_name AS "partName",u.service_title AS "serviceTitle",u.created_at AS "createdAt",c.id AS "postId"
    FROM mycar_project_updates u LEFT JOIN community_posts c ON c.id=u.id AND c.project_id=u.project_id AND c.hidden_at IS NULL
    WHERE u.project_id=$1 AND ($2::uuid IS NULL OR (u.created_at,u.id)<(
      SELECT created_at,id FROM mycar_project_updates WHERE id=$2 AND project_id=$1))
    ORDER BY u.created_at DESC,u.id DESC LIMIT 13`, [project.id, before]);
  const updates = rows.slice(0, 12);
  return communityJson({ project, updates, next: rows.length > 12 ? updates.at(-1)?.id : null });
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar seu projeto.", 401);
  const input = await request.json().catch(() => null);
  if (input?.action === "title") {
    const title = typeof input.title === "string" ? input.title.trim() : "";
    if (!title || title.length > 90 || title.includes("\u0000")) return communityError("Informe um título de até 90 caracteres.", 400);
    const { rows } = await dbQuery(`INSERT INTO mycar_projects (user_id,title) VALUES ($1,$2)
      ON CONFLICT (user_id) DO UPDATE SET title=EXCLUDED.title RETURNING id,title`, [member.id, title]);
    return communityJson(rows[0]);
  }
  if (!isCommunityId(input?.id)) return communityError("Atualização inválida.", 400);
  if (input?.action === "update") {
    const body = typeof input.body === "string" ? input.body.trim() : "";
    const photo = input.photo ? communityPhoto(input.photo) : null;
    const partId = input.partId || null;
    const serviceId = input.serviceId || null;
    if (body.length > 1000 || body.includes("\u0000") || (input.photo && !photo)
      || (partId && !isCommunityId(partId)) || (serviceId && !isCommunityId(serviceId))
      || (!body && !photo && !partId && !serviceId)) return communityError("Adicione um relato, foto, peça ou serviço à atualização.", 400);
    const { rows } = await dbQuery(`INSERT INTO mycar_project_updates (id,project_id,body,photo,part_name,service_title)
      SELECT $1,p.id,$3,$4,part.name,m.title FROM mycar_projects p
      LEFT JOIN parts part ON part.id=$5 AND part.user_id=p.user_id
      LEFT JOIN maintenance m ON m.id=$6 AND m.user_id=p.user_id
      WHERE p.user_id=$2 AND ($5::uuid IS NULL OR part.id IS NOT NULL) AND ($6::uuid IS NULL OR m.id IS NOT NULL)
      ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id WHERE mycar_project_updates.project_id=EXCLUDED.project_id RETURNING id`,
    [input.id, member.id, body, photo, partId, serviceId]);
    return rows[0] ? communityJson(rows[0], 201) : communityError("Projeto, peça ou serviço indisponível.", 404);
  }
  if (input?.action !== "publish") return communityError("Ação inválida.", 400);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const pageId = input.pageId ?? null;
  if (pageId !== null && !isCommunityId(pageId)) return communityError("Página inválida.", 400);
  const { rows: [update] } = await dbQuery<{ title: string; body: string; brand: string; model: string; year: number; engine: string }>(
    `SELECT p.title,u.body,v.brand,v.model,v.year,v.engine FROM mycar_project_updates u
     JOIN mycar_projects p ON p.id=u.project_id LEFT JOIN vehicles v ON v.user_id=p.user_id
     WHERE u.id=$1 AND p.user_id=$2`, [input.id, member.id]);
  if (!update) return communityError("Atualização indisponível.", 404);
  const vehicle = input.shareVehicle === true ? communityVehicle(update) : null;
  const error = insultError({ "o título do projeto": update.title, "a atualização": update.body, "os dados do veículo": vehicle });
  if (error) return error;
  const { rows } = await dbQuery(`INSERT INTO community_posts (id,user_id,author_name,body,topic,vehicle,photo,project_id,project_update_id,project_title,page_id)
    SELECT u.id,p.user_id,COALESCE(pg.name,cp.name,$3),CASE WHEN u.body='' AND u.photo IS NULL THEN 'Atualização do projeto' ELSE u.body END,
      'projetos',$4,u.photo,p.id,u.id,p.title,pg.id FROM mycar_project_updates u JOIN mycar_projects p ON p.id=u.project_id
    LEFT JOIN community_profiles cp ON cp.user_id=p.user_id
    LEFT JOIN community_pages pg ON pg.id=$6 AND pg.owner_user_id=p.user_id
    WHERE u.id=$1 AND p.user_id=$2 AND p.title=$5 AND ($6::uuid IS NULL OR pg.id IS NOT NULL)
    ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id
      WHERE community_posts.user_id=$2 AND community_posts.project_id=EXCLUDED.project_id AND community_posts.hidden_at IS NULL RETURNING id`,
  [input.id, member.id, member.name, vehicle, update.title, pageId]);
  return rows[0] ? communityJson(rows[0], 201) : communityError("A publicação está indisponível. Recarregue o projeto.", 409);
}

export async function DELETE(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar seu projeto.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Atualização inválida.", 400);
  const { rows } = await dbQuery(`DELETE FROM mycar_project_updates u USING mycar_projects p
    WHERE u.id=$1 AND u.project_id=p.id AND p.user_id=$2 RETURNING u.id`, [id, member.id]);
  return rows[0] ? communityJson({ ok: true }) : communityError("Atualização indisponível.", 404);
}

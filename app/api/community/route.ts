import { dbQuery } from "@/lib/db";
import { communityInterests, communityLink, communityQuestionSearch, communitySearchWords, communityVehicle, isCommunityId, isCommunityTopic, type CommunityPart, type CommunityPost } from "@/lib/community";
import { communityError, communityJson, communityMember, communityPage, communityPhoto, parseCommunityCursor, visibleCommunityMessage } from "@/lib/community-server";
import { inferCommunityQuestionTopic } from "@/lib/community-question-topic";
import { hasInsults, insultError, visiblePublicText } from "@/lib/content-language";

const pageSize = 12;

export async function GET(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const params = new URL(request.url).searchParams;
  const topic = params.get("topic");
  const postId = params.get("post");
  const search = params.get("q") ?? "";
  const model = params.get("model")?.trim() || null;
  const projectId = params.get("project");
  const related = params.get("related") === "1";
  const solved = params.get("solved") === "1" || related;
  const recommended = params.get("recommended") === "1";
  const interests = recommended ? communityInterests(params.getAll("interest")) : [];
  const after = params.get("after");
  const rank = recommended && after ? after.split("~", 1)[0] : "0";
  const cursor = parseCommunityCursor(recommended && after ? after.slice(rank.length + 1) : after);
  if ((topic && !isCommunityTopic(topic)) || (postId !== null && !isCommunityId(postId)) || search.length > 100
    || (projectId !== null && !isCommunityId(projectId)) || (model && (model.length > 110 || model.includes("\u0000")))
    || search.includes("\u0000") || !/^-?\d{1,3}$/.test(rank)
    || !cursor || (after && !cursor.id)) return communityError("Filtro inválido.", 400);
  const terms = related ? communityQuestionSearch(search) : communitySearchWords(search);
  if (related && !terms.length) return communityJson({ items: [], next: null });
  const size = related ? 3 : pageSize;
  const { rows } = await dbQuery<CommunityPost & { rank: number }>(
    `WITH member_vehicle AS (
       SELECT mycar_model_key(brand || ' ' || model) AS label FROM vehicles
       WHERE user_id=$1 AND $8::boolean AND btrim(brand)<>'' AND btrim(model)<>''
     ), member_models AS (
       SELECT model_key FROM community_model_follows WHERE user_id=$1 AND $8::boolean
     ), taste_signals AS (
       SELECT post_id,CASE kind WHEN 'save' THEN 3 ELSE 1 END AS weight FROM community_reactions WHERE user_id=$1 AND $8::boolean
       UNION ALL
       SELECT post_id,-3 FROM community_post_dismissals WHERE user_id=$1 AND $8::boolean AND created_at>=now()-interval '120 days'
     ), taste AS (
       SELECT COALESCE(p.question_topic,p.topic) AS topic,LEAST(9,GREATEST(-8,sum(s.weight)))::int AS weight
       FROM taste_signals s JOIN community_posts p ON p.id=s.post_id AND p.hidden_at IS NULL AND p.created_at>=now()-interval '120 days'
       GROUP BY COALESCE(p.question_topic,p.topic)
     ), candidates AS (
       SELECT p.id,p.created_at,COALESCE(pg.name,cp.name,p.author_name) AS author,f.id AS "followId",
         pf.project_id IS NOT NULL AS "projectFollowed", CASE
           WHEN v.label=n.tag THEN 24 WHEN strpos(n.body,' '||v.label||' ')>0 THEN 16 ELSE 0 END AS vehicle_rank,
         CASE WHEN $8::boolean THEN
           CASE WHEN p.topic=ANY($12::text[]) OR p.question_topic=ANY($12::text[]) THEN 7 ELSE 0 END
           + CASE WHEN EXISTS (SELECT 1 FROM member_models WHERE model_key=n.tag) THEN 10
               WHEN EXISTS (SELECT 1 FROM member_models WHERE strpos(n.body,' '||model_key||' ')>0
                 OR strpos(' '||n.tag||' ',' '||model_key||' ')>0) THEN 7 ELSE 0 END
           + CASE WHEN f.id IS NOT NULL THEN 4 ELSE 0 END
           + CASE WHEN pf.project_id IS NOT NULL THEN 12 ELSE 0 END
           + COALESCE(t.weight,0) ELSE 0 END AS preference_rank
       FROM community_posts p
       LEFT JOIN community_pages pg ON pg.id=p.page_id
       LEFT JOIN community_profiles cp ON cp.user_id=p.user_id AND p.page_id IS NULL
       LEFT JOIN community_follows f ON f.follower_user_id=$1 AND (
         (p.page_id IS NULL AND f.author_user_id=p.user_id) OR f.page_id=p.page_id
       )
       LEFT JOIN member_vehicle v ON TRUE
       LEFT JOIN community_project_follows pf ON pf.user_id=$1 AND pf.project_id=p.project_id
       LEFT JOIN taste t ON t.topic=COALESCE(p.question_topic,p.topic)
       CROSS JOIN LATERAL (SELECT mycar_model_key(split_part(p.vehicle,' · ',1)) AS tag,
         ' '||mycar_model_key(p.body)||' ' AS body,
         translate(lower(concat_ws(' ',p.body,p.vehicle,COALESCE(pg.name,cp.name,p.author_name),p.recommended_part->>'name')),
           'áàâãäéèêëíìîïóòôõöúùûüç','aaaaaeeeeiiiiooooouuuuc') AS search_text) n
       WHERE p.hidden_at IS NULL AND ($2::text IS NULL OR p.topic=$2 OR p.question_topic=$2)
         AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.kind='save' AND r.user_id=$1))
         AND (NOT $7::boolean OR f.id IS NOT NULL OR pf.project_id IS NOT NULL)
         AND ($11::uuid IS NULL OR p.id=$11)
         AND ($13::uuid IS NULL OR p.project_id=$13)
         AND (NOT $14::boolean OR (p.topic='duvidas' AND EXISTS (
           SELECT 1 FROM community_comments answer WHERE answer.id=p.accepted_comment_id AND answer.post_id=p.id AND answer.hidden_at IS NULL)))
         AND ($15::text IS NULL OR (mycar_model_key($15)<>'' AND (
           strpos(' '||n.tag||' ',' '||mycar_model_key($15)||' ')>0 OR strpos(n.body,' '||mycar_model_key($15)||' ')>0)))
         AND (NOT $8::boolean OR $11 IS NOT NULL OR NOT EXISTS (
           SELECT 1 FROM community_post_dismissals d WHERE d.user_id=$1 AND d.post_id=p.id))
         AND (SELECT count(*) FROM unnest($10::text[]) AS term WHERE strpos(n.search_text,term)>0)
           >=CASE WHEN $16::boolean THEN least(2,cardinality($10::text[])) ELSE cardinality($10::text[]) END
     ), ranked AS (
       SELECT *,vehicle_rank+preference_rank AS rank FROM candidates
     ), page AS (
       SELECT id,author,"followId",rank,vehicle_rank,"projectFollowed" FROM ranked
       WHERE ($4::timestamptz IS NULL OR (rank,created_at,id)<($9::int,$4::timestamptz,$5::uuid))
       ORDER BY rank DESC, created_at DESC, id DESC LIMIT $6
     )
     SELECT p.id, page.author, p.body, p.topic, p.question_topic AS "questionTopic", p.link, p.vehicle, p.photo IS NOT NULL AS "hasPhoto",
       CASE WHEN p.page_id IS NULL THEN 'person' ELSE 'page' END AS "authorKind",
       COALESCE(p.page_id::text, encode(sha256(convert_to(p.user_id, 'UTF8')), 'hex')) AS "authorKey",
       jsonb_build_object(
         'mode', CASE WHEN p.page_id IS NOT NULL THEN 'page' ELSE COALESCE(cp.mode,'personal') END,
         'category', COALESCE(pg.category,cp.category),
         'bio', COALESCE(pg.bio,cp.bio,''),
         'city', COALESCE(pg.city,cp.city,''),
         'contactUrl', COALESCE(pg.contact_url,CASE WHEN cp.mode='professional' THEN cp.contact_url END)
       ) AS "authorInfo",
       page."followId", page.rank, page.vehicle_rank>0 AS "matchesVehicle",
       answer.id AS "acceptedCommentId",
       CASE WHEN $14::boolean AND answer.id IS NOT NULL THEN jsonb_build_object('author',answer.author_name,'body',answer.body) END AS "acceptedAnswer",
       CASE WHEN p.project_id IS NOT NULL THEN jsonb_build_object('id',p.project_id,'title',p.project_title,'followed',page."projectFollowed") END AS project,
       p.recommended_part AS "recommendedPart",
       EXISTS (SELECT 1 FROM parts WHERE user_id=$1 AND source_community_post_id=p.id) AS "recommendedPartSaved",
       to_char(p.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAt",
       p.user_id=$1 AS own,
       (SELECT count(*)::int FROM community_reactions r WHERE r.post_id=p.id AND r.kind='like') AS likes,
       (SELECT count(*)::int FROM community_comments c WHERE c.post_id=p.id AND c.hidden_at IS NULL) AS comments,
       EXISTS (SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.kind='like' AND r.user_id=$1) AS liked,
       EXISTS (SELECT 1 FROM community_reactions r WHERE r.post_id=p.id AND r.kind='save' AND r.user_id=$1) AS saved
     FROM page JOIN community_posts p ON p.id=page.id
     LEFT JOIN community_pages pg ON pg.id=p.page_id
     LEFT JOIN community_profiles cp ON cp.user_id=p.user_id AND p.page_id IS NULL
     LEFT JOIN community_comments answer ON answer.id=p.accepted_comment_id AND answer.post_id=p.id AND answer.hidden_at IS NULL
     ORDER BY page.rank DESC, p.created_at DESC, p.id DESC`,
    [member.id, topic || null, params.get("saved") === "1", cursor.time, cursor.id, postId ? 1 : size + 1,
      params.get("following") === "1", recommended, Number(rank), terms, postId, interests, projectId, solved, model, related],
  );
  const visible = rows.map(post => ({
    ...visibleCommunityMessage(post),
    vehicle: hasInsults(post.vehicle) ? null : post.vehicle,
    acceptedAnswer: post.acceptedAnswer ? visibleCommunityMessage(post.acceptedAnswer) : undefined,
    project: post.project ? { ...post.project, title: visiblePublicText(post.project.title ?? "", "Projeto") } : undefined,
    recommendedPart: hasInsults(post.recommendedPart?.name) || hasInsults(post.recommendedPart?.store) ? null : post.recommendedPart,
  }));
  if (postId) return visible[0] ? communityJson(visible[0]) : communityError("Publicação indisponível.", 404);
  const page = communityPage(visible, size);
  return communityJson({ ...page, next: recommended && page.next ? `${page.items.at(-1)?.rank}~${page.next}` : page.next });
}

export async function POST(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para publicar.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const input = await request.json().catch(() => null);
  if (!isCommunityId(input?.id)) return communityError("Publicação inválida.", 400);
  const pageId = input.pageId ?? null;
  if (pageId !== null && !isCommunityId(pageId)) return communityError("Página inválida.", 400);
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  const topic = input?.question === true ? "duvidas" : input?.topic || "geral";
  const link = typeof input?.link === "string" && input.link.trim() ? communityLink(input.link.trim()) : null;
  const photo = input?.photo ? communityPhoto(input.photo) : null;
  if ((!body && !photo) || body.length > 1500 || body.includes("\u0000")) return communityError("Escreva até 1.500 caracteres ou adicione uma foto.", 400);
  const textError = insultError({ "sua publicação": body });
  if (textError) return textError;
  if (!isCommunityTopic(topic)) return communityError("Escolha um assunto válido.", 400);
  const questionTopic = topic === "duvidas" ? inferCommunityQuestionTopic(body) : null;
  if (input?.link && !link) return communityError("Informe um link começando com http:// ou https://.", 400);
  if (input?.photo && !photo) return communityError("A foto é inválida ou excede o tamanho permitido.", 400);
  let part: CommunityPart | null = null;
  if (input?.recommendedPartId) {
    if (!isCommunityId(input.recommendedPartId)) return communityError("A peça selecionada é inválida.", 400);
    const { rows } = await dbQuery<CommunityPart>(
      `SELECT name,store,price::float8 AS price,url FROM parts
       WHERE id=$1 AND user_id=$2 AND btrim(store)<>'' AND (price_recorded OR price>0)`,
      [input.recommendedPartId, member.id],
    );
    if (!rows[0]) return communityError("Escolha uma peça da sua lista com loja ou pessoa e preço registrados.", 400);
    const partError = insultError({ "o nome da peça": rows[0].name, "o nome da loja ou da pessoa": rows[0].store });
    if (partError) return partError;
    part = { ...rows[0], url: communityLink(rows[0].url) ?? "" };
  }
  let vehicle = null;
  if (input?.shareVehicle === true) {
    const { rows } = await dbQuery<{ brand: string; model: string; year: number; engine: string }>(
      "SELECT brand,model,year,engine FROM vehicles WHERE user_id=$1", [member.id],
    );
    vehicle = rows[0] ? communityVehicle(rows[0]) : null;
    const vehicleError = insultError({ "os dados do veículo compartilhado": vehicle });
    if (vehicleError) return vehicleError;
  }
  const result = await dbQuery<{ id: string }>(
    `WITH selected_page AS (SELECT name FROM community_pages WHERE id=$10::uuid AND owner_user_id=$2)
     INSERT INTO community_posts (id,user_id,author_name,body,topic,link,vehicle,photo,recommended_part,page_id,question_topic)
     SELECT $1,$2,COALESCE((SELECT name FROM selected_page),(SELECT name FROM community_profiles WHERE user_id=$2),$3),
       $4,$5,$6,$7,$8,$9,$10::uuid,$11
     WHERE $10::uuid IS NULL OR EXISTS (SELECT 1 FROM selected_page)
     ON CONFLICT (id) DO UPDATE SET id=EXCLUDED.id WHERE community_posts.user_id=EXCLUDED.user_id AND community_posts.hidden_at IS NULL
     RETURNING id`,
    [input.id, member.id, member.name, body, topic, link, vehicle, photo, part, pageId, questionTopic],
  );
  return result.rows[0] ? communityJson({ id: result.rows[0].id }, 201) : communityError("Publicação indisponível.", 409);
}

export async function PATCH(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  if (member.suspendedUntil) return communityError("Suas interações na Comunidade estão suspensas temporariamente.", 403);
  const input = await request.json().catch(() => null);
  if (!isCommunityId(input?.id) || !["like", "save"].includes(input?.kind) || typeof input.active !== "boolean") {
    return communityError("Ação inválida.", 400);
  }
  if (input.active) {
    await dbQuery(
      `INSERT INTO community_reactions (post_id,user_id,kind)
       SELECT id,$2,$3 FROM community_posts WHERE id=$1 AND hidden_at IS NULL
       ON CONFLICT DO NOTHING`, [input.id, member.id, input.kind],
    );
  } else {
    await dbQuery("DELETE FROM community_reactions WHERE post_id=$1 AND user_id=$2 AND kind=$3", [input.id, member.id, input.kind]);
  }
  const { rows } = await dbQuery<{ likes: number; liked: boolean; saved: boolean }>(
    `SELECT
       (SELECT count(*)::int FROM community_reactions WHERE post_id=p.id AND kind='like') AS likes,
       EXISTS (SELECT 1 FROM community_reactions WHERE post_id=p.id AND user_id=$2 AND kind='like') AS liked,
       EXISTS (SELECT 1 FROM community_reactions WHERE post_id=p.id AND user_id=$2 AND kind='save') AS saved
     FROM community_posts p WHERE p.id=$1 AND p.hidden_at IS NULL`, [input.id, member.id],
  );
  return rows[0] ? communityJson(rows[0]) : communityError("Publicação indisponível.", 404);
}

export async function DELETE(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para acessar a comunidade.", 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!isCommunityId(id)) return communityError("Publicação inválida.", 400);
  const result = await dbQuery("DELETE FROM community_posts WHERE id=$1 AND user_id=$2", [id, member.id]);
  return result.rowCount ? communityJson({ ok: true }) : communityError("Publicação indisponível.", 404);
}

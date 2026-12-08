import { dbQuery } from "@/lib/db";
import { isCommunityId } from "@/lib/community";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { visiblePublicText } from "@/lib/content-language";
import type { SharedGarage } from "@/lib/garage-visibility";
import { receiptContentType } from "@/lib/maintenance-details";

const visibleGarage = `FROM community_posts p JOIN mycar_garage_visibility g ON g.user_id=p.user_id AND g.enabled
  LEFT JOIN vehicles v ON v.user_id=p.user_id AND g.show_vehicle
  WHERE p.id=$1 AND p.page_id IS NULL AND p.hidden_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM mycar_account_restrictions r WHERE r.user_id::text=p.user_id AND r.banned)`;

export async function GET(request: Request) {
  if (!(await communityMember())) return communityError("Entre para visitar esta garagem.", 401);
  const params = new URL(request.url).searchParams;
  const postId = params.get("post");
  if (!isCommunityId(postId)) return communityError("Publicação inválida.", 400);

  if (params.get("foto") === "1") {
    const { rows: [row] } = await dbQuery<{ photo: string }>(`SELECT v.photo_data AS photo ${visibleGarage} AND g.show_photo`, [postId]);
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(row?.photo ?? "");
    if (!match) return communityError("Foto indisponível.", 404);
    const [, contentType, encoded] = match;
    const photo = Buffer.from(encoded, "base64");
    if (receiptContentType(photo) !== contentType) return communityError("Foto indisponível.", 404);
    return new Response(new Uint8Array(photo), { headers: {
      "Content-Type": contentType, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
    } });
  }

  const { rows: [garage] } = await dbQuery<SharedGarage>(
    `SELECT CASE WHEN v.user_id IS NOT NULL AND (btrim(v.brand)<>'' OR btrim(v.model)<>'')
       THEN concat_ws(' ',NULLIF(btrim(v.brand),''),NULLIF(btrim(v.model),''),v.year) END AS vehicle,
       COALESCE(g.show_photo AND v.photo_data ~ '^data:image/(jpeg|png|webp);base64,',false) AS "hasPhoto",
       ARRAY(SELECT item.name FROM parts item WHERE item.user_id=p.user_id AND item.id=ANY(g.visible_part_ids) AND item.owned
         ORDER BY item.name,item.id) AS owned,
       ARRAY(SELECT item.name FROM parts item WHERE item.user_id=p.user_id AND item.id=ANY(g.visible_part_ids) AND NOT item.owned
         ORDER BY item.name,item.id) AS wanted
     ${visibleGarage}`, [postId],
  );
  return communityJson(garage ? {
    vehicle: garage.vehicle ? visiblePublicText(garage.vehicle, "Carro") : null,
    hasPhoto: garage.hasPhoto,
    owned: garage.owned.map(name => visiblePublicText(name, "Peça")),
    wanted: garage.wanted.map(name => visiblePublicText(name, "Peça")),
  } : null);
}

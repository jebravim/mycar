import { dbQuery } from "@/lib/db";
import { communityError, communityJson, communityMember } from "@/lib/community-server";
import { parseGarageVisibility, privateGarage, type GarageVisibility } from "@/lib/garage-visibility";

export async function GET() {
  const member = await communityMember();
  if (!member) return communityError("Entre para configurar sua garagem.", 401);
  const { rows: [visibility] } = await dbQuery<GarageVisibility>(
    `SELECT enabled,show_vehicle AS "showVehicle",show_photo AS "showPhoto",visible_part_ids AS "partIds"
     FROM mycar_garage_visibility WHERE user_id=$1`, [member.id],
  );
  return communityJson(visibility ?? privateGarage);
}

export async function PUT(request: Request) {
  const member = await communityMember();
  if (!member) return communityError("Entre para configurar sua garagem.", 401);
  const visibility = parseGarageVisibility(await request.json().catch(() => null));
  if (!visibility) return communityError("Confira as opções de visibilidade da sua garagem.", 400);
  const { rows: [saved] } = await dbQuery<GarageVisibility>(
    `INSERT INTO mycar_garage_visibility (user_id,enabled,show_vehicle,show_photo,visible_part_ids)
     VALUES ($1,$2,$3,$4,ARRAY(SELECT id FROM parts WHERE user_id=$1 AND id=ANY($5::uuid[]) ORDER BY id))
     ON CONFLICT (user_id) DO UPDATE SET enabled=EXCLUDED.enabled,show_vehicle=EXCLUDED.show_vehicle,
       show_photo=EXCLUDED.show_photo,visible_part_ids=EXCLUDED.visible_part_ids
     RETURNING enabled,show_vehicle AS "showVehicle",show_photo AS "showPhoto",visible_part_ids AS "partIds"`,
    [member.id, visibility.enabled, visibility.showVehicle, visibility.showPhoto, visibility.partIds],
  );
  return communityJson(saved);
}

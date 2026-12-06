import { createHash } from "node:crypto";
import { dbQuery } from "@/lib/db";
import { accountSession } from "@/lib/session";

export async function GET() {
  const account = await accountSession();
  if (account.status !== "active") return Response.json({ error: "Não autorizado" }, { status: 401 });
  const userId = account.id;

  const [vehicle, maintenance, parts] = await Promise.all([
    dbQuery(`SELECT nickname, plate, brand, model, year, mileage, photo_data AS photo,
      photo_background AS "photoBackground", motul_guide_id AS "motulGuideId",
      engine, fuel, oil_viscosity AS "oilViscosity", oil_spec AS "oilSpec",
      oil_capacity_l::float8 AS "oilCapacity", oil_change_km AS "oilChangeKm",
      oil_change_months AS "oilChangeMonths", last_oil_change_date AS "lastOilChangeDate",
      last_oil_change_mileage AS "lastOilChangeMileage",
      notification_days_before AS "notificationDaysBefore"
      FROM vehicles WHERE user_id = $1`, [userId]),
    dbQuery(`SELECT m.id, title, scheduled_date::text AS date, mileage, category, estimated_cost::float8 AS cost, notes, done,
      completed_date::text AS "completedDate", completed_mileage AS "completedMileage",
      paid_cost::float8 AS "paidCost", is_oil_change AS "isOilChange", linked_parts AS "linkedParts", used_part_ids AS "usedPartIds",
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',r.id,'filename',r.filename,'contentType',r.content_type) ORDER BY r.created_at,r.id)
        FROM maintenance_receipts r WHERE r.maintenance_id=m.id),'[]'::jsonb) AS receipts
      FROM maintenance m WHERE user_id = $1 ORDER BY done, completed_date DESC NULLS LAST, scheduled_date, created_at`, [userId]),
    dbQuery(`SELECT id, name, url, price::float8 AS price, store, image_url AS image, notes, price_source, owned, price_recorded,
      manual_photo_version AS "manualPhotoVersion" FROM parts WHERE user_id = $1 ORDER BY created_at DESC`, [userId]),
  ]);

  return Response.json({
    vehicle: vehicle.rows[0] ?? {
      nickname: "", plate: "", brand: "", model: "", year: null, mileage: 0, photo: "", photoBackground: null, motulGuideId: null,
      engine: "", fuel: "", oilViscosity: "", oilSpec: "", oilCapacity: "",
      oilChangeKm: 10000, oilChangeMonths: 12, lastOilChangeDate: "",
      lastOilChangeMileage: null, notificationDaysBefore: 7,
    },
    account: { verified: account.verified,
      communityPreferencesKey: createHash("sha256").update(`community-interests:${userId}`).digest("hex").slice(0, 24) },
    maintenance: maintenance.rows,
    parts: parts.rows,
  });
}

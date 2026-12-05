import { dbQuery } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });

  const [vehicle, maintenance, parts] = await Promise.all([
    dbQuery(`SELECT nickname, plate, brand, model, year, mileage, photo_data AS photo,
      photo_background AS "photoBackground", motul_guide_id AS "motulGuideId",
      engine, fuel, oil_viscosity AS "oilViscosity", oil_spec AS "oilSpec",
      oil_capacity_l::float8 AS "oilCapacity", oil_change_km AS "oilChangeKm",
      oil_change_months AS "oilChangeMonths", last_oil_change_date AS "lastOilChangeDate",
      last_oil_change_mileage AS "lastOilChangeMileage",
      notification_days_before AS "notificationDaysBefore"
      FROM vehicles WHERE user_id = $1`, [userId]),
    dbQuery(`SELECT id, title, scheduled_date::text AS date, mileage, category, estimated_cost::float8 AS cost, notes, done,
      completed_date::text AS "completedDate", completed_mileage AS "completedMileage",
      paid_cost::float8 AS "paidCost", is_oil_change AS "isOilChange"
      FROM maintenance WHERE user_id = $1 ORDER BY done, completed_date DESC NULLS LAST, scheduled_date, created_at`, [userId]),
    dbQuery("SELECT id, name, url, price::float8 AS price, store, image_url AS image, notes, price_source, owned, price_recorded FROM parts WHERE user_id = $1 ORDER BY created_at DESC", [userId]),
  ]);

  return Response.json({
    vehicle: vehicle.rows[0] ?? {
      nickname: "", plate: "", brand: "", model: "", year: null, mileage: 0, photo: "", photoBackground: null, motulGuideId: null,
      engine: "", fuel: "", oilViscosity: "", oilSpec: "", oilCapacity: "",
      oilChangeKm: 10000, oilChangeMonths: 12, lastOilChangeDate: "",
      lastOilChangeMileage: 0, notificationDaysBefore: 7,
    },
    maintenance: maintenance.rows,
    parts: parts.rows,
  });
}

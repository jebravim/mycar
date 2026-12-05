import { dbQuery } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });

  const [vehicle, maintenance, parts] = await Promise.all([
    dbQuery("SELECT nickname, plate, brand, model, year, mileage, photo_data AS photo FROM vehicles WHERE user_id = $1", [userId]),
    dbQuery("SELECT id, title, scheduled_date AS date, mileage, category, estimated_cost::float8 AS cost, notes, done FROM maintenance WHERE user_id = $1 ORDER BY done, scheduled_date, created_at", [userId]),
    dbQuery("SELECT id, name, url, price::float8 AS price, store, image_url AS image, notes, price_source FROM parts WHERE user_id = $1 ORDER BY created_at DESC", [userId]),
  ]);

  return Response.json({
    vehicle: vehicle.rows[0] ?? { nickname: "", plate: "", brand: "", model: "", year: null, mileage: 0, photo: "" },
    maintenance: maintenance.rows,
    parts: parts.rows,
  });
}

import { dbQuery } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export async function PUT(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json();
  const mileage = Math.max(0, Number(body.mileage) || 0);
  const year = body.year ? Number(body.year) : null;
  const photo = typeof body.photo === "string" && body.photo.length < 2_000_000 ? body.photo : "";

  await dbQuery(
    `INSERT INTO vehicles (user_id, nickname, plate, brand, model, year, mileage, photo_data, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
     ON CONFLICT (user_id) DO UPDATE SET nickname=EXCLUDED.nickname, plate=EXCLUDED.plate,
     brand=EXCLUDED.brand, model=EXCLUDED.model, year=EXCLUDED.year, mileage=EXCLUDED.mileage,
     photo_data=EXCLUDED.photo_data, updated_at=now()`,
    [userId, String(body.nickname || "").slice(0, 80), String(body.plate || "").toUpperCase().slice(0, 8), String(body.brand || "").slice(0, 60), String(body.model || "").slice(0, 80), year, mileage, photo]
  );
  return Response.json({ ok: true });
}

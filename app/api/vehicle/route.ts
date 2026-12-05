import { dbQuery } from "@/lib/db";
import { isMotulCatalogId } from "@/lib/oil-lookup";
import { requireUserId } from "@/lib/session";
import { insultError } from "@/lib/content-language";

export async function PUT(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json();
  const languageError = insultError({
    "o apelido do veículo": body.nickname, "a marca": body.brand, "o modelo": body.model, "a motorização": body.engine,
    "o combustível": body.fuel, "a viscosidade do óleo": body.oilViscosity, "a norma do óleo": body.oilSpec,
  });
  if (languageError) return languageError;
  const mileage = Math.max(0, Number(body.mileage) || 0);
  const year = body.year ? Number(body.year) : null;
  const photo = typeof body.photo === "string" && body.photo.length < 2_000_000 ? body.photo : "";
  const hasPhotoBackground = Object.hasOwn(body, "photoBackground");
  const hasMotulGuideId = Object.hasOwn(body, "motulGuideId");
  const motulGuideId = isMotulCatalogId(body.motulGuideId) ? body.motulGuideId : null;
  const photoBackground = body.photoBackground ?? null;
  if (photoBackground !== null && (typeof photoBackground !== "string"
    || photoBackground.length !== 7 || !/^#[0-9a-f]{6}$/i.test(photoBackground))) {
    return Response.json({ error: "Cor do fundo inválida" }, { status: 400 });
  }
  const positiveInt = (value: unknown, fallback: number | null = null) => {
    const parsed = Math.round(Number(value));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  const oilCapacity = Number(body.oilCapacity);
  const notificationDays = Math.min(90, Math.max(1, positiveInt(body.notificationDaysBefore, 7) || 7));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.lastOilChangeDate || "")) ? body.lastOilChangeDate : null;
  const oilMileage = body.lastOilChangeMileage;
  const lastOilChangeMileage = oilMileage != null && (Number(oilMileage) > 0 || (date && Number(oilMileage) === 0))
    ? Math.max(0, Number(oilMileage)) : null;

  await dbQuery(
    `INSERT INTO vehicles (user_id, nickname, plate, brand, model, year, mileage, photo_data,
       engine, fuel, oil_viscosity, oil_spec, oil_capacity_l, oil_change_km, oil_change_months,
       last_oil_change_date, last_oil_change_mileage, notification_days_before, photo_background, motul_guide_id, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$21,now())
     ON CONFLICT (user_id) DO UPDATE SET nickname=EXCLUDED.nickname, plate=EXCLUDED.plate,
     brand=EXCLUDED.brand, model=EXCLUDED.model, year=EXCLUDED.year, mileage=EXCLUDED.mileage,
     photo_data=EXCLUDED.photo_data, engine=EXCLUDED.engine, fuel=EXCLUDED.fuel,
     oil_viscosity=EXCLUDED.oil_viscosity, oil_spec=EXCLUDED.oil_spec,
     oil_capacity_l=EXCLUDED.oil_capacity_l, oil_change_km=EXCLUDED.oil_change_km,
     oil_change_months=EXCLUDED.oil_change_months,
     last_oil_change_date=EXCLUDED.last_oil_change_date,
     last_oil_change_mileage=EXCLUDED.last_oil_change_mileage,
     photo_background=CASE WHEN $20::boolean THEN EXCLUDED.photo_background ELSE vehicles.photo_background END,
     motul_guide_id=CASE WHEN $22::boolean THEN EXCLUDED.motul_guide_id
       WHEN (vehicles.brand, vehicles.model, vehicles.year, vehicles.engine, vehicles.fuel)
         IS NOT DISTINCT FROM (EXCLUDED.brand, EXCLUDED.model, EXCLUDED.year, EXCLUDED.engine, EXCLUDED.fuel)
         THEN vehicles.motul_guide_id ELSE NULL END,
     notification_days_before=EXCLUDED.notification_days_before, updated_at=now()`,
    [
      userId, String(body.nickname || "").slice(0, 80), String(body.plate || "").toUpperCase().slice(0, 8),
      String(body.brand || "").slice(0, 60), String(body.model || "").slice(0, 80), year, mileage, photo,
      String(body.engine || "").slice(0, 80), String(body.fuel || "").slice(0, 30),
      String(body.oilViscosity || "").slice(0, 30), String(body.oilSpec || "").slice(0, 120),
      Number.isFinite(oilCapacity) && oilCapacity > 0 ? oilCapacity : null,
      positiveInt(body.oilChangeKm), positiveInt(body.oilChangeMonths), date, lastOilChangeMileage, notificationDays,
      photoBackground?.toLowerCase() ?? null, hasPhotoBackground,
      motulGuideId, hasMotulGuideId,
    ]
  );
  return Response.json({ ok: true });
}

import { dbQuery } from "@/lib/db";
import { parseMaintenanceCompletion } from "@/lib/maintenance-completion";
import { requireUserId } from "@/lib/session";

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json();
  if (!body.title || !/^\d{4}-\d{2}-\d{2}$/.test(body.date || "")) return Response.json({ error: "Título e data são obrigatórios" }, { status: 400 });
  const result = await dbQuery<{ id: string }>(
    `INSERT INTO maintenance (user_id,title,scheduled_date,mileage,category,estimated_cost,notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [userId, String(body.title).slice(0,120), body.date, Math.max(0, Number(body.mileage)||0), String(body.category||"Outro").slice(0,40), Math.max(0, Number(body.cost)||0), String(body.notes||"").slice(0,500)]
  );
  return Response.json({ id: result.rows[0].id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)
    || typeof body.done !== "boolean") {
    return Response.json({ error: "Serviço inválido" }, { status: 400 });
  }
  if (!body.done || !Object.hasOwn(body, "completedDate")) {
    const result = await dbQuery("UPDATE maintenance SET done=$1 WHERE id=$2 AND user_id=$3", [body.done, body.id, userId]);
    return result.rowCount ? Response.json({ ok: true }) : Response.json({ error: "Serviço não encontrado" }, { status: 404 });
  }
  const completion = parseMaintenanceCompletion(body);
  if (!completion) return Response.json({ error: "Confira a data, a quilometragem e o valor pago." }, { status: 400 });
  const result = await dbQuery(
    `WITH completed AS (
       UPDATE maintenance
       SET done=TRUE, completed_date=$3, completed_mileage=$4, paid_cost=$5, is_oil_change=$6
       WHERE id=$1 AND user_id=$2 AND (NOT done OR completed_date IS NULL)
       RETURNING user_id, completed_date, completed_mileage, is_oil_change
     ), odometer AS (
       UPDATE vehicles AS v SET
         mileage=GREATEST(v.mileage, c.completed_mileage),
         last_oil_change_date=CASE WHEN c.is_oil_change
           THEN GREATEST(v.last_oil_change_date, c.completed_date) ELSE v.last_oil_change_date END,
         last_oil_change_mileage=CASE
           WHEN c.is_oil_change AND (v.last_oil_change_date IS NULL OR c.completed_date > v.last_oil_change_date)
             THEN c.completed_mileage
           WHEN c.is_oil_change AND c.completed_date = v.last_oil_change_date
             THEN GREATEST(v.last_oil_change_mileage, c.completed_mileage)
           ELSE v.last_oil_change_mileage END,
         updated_at=now()
       FROM completed AS c WHERE v.user_id=c.user_id
     ) SELECT user_id FROM completed`,
    [body.id, userId, completion.completedDate, completion.completedMileage, completion.paidCost, completion.isOilChange],
  );
  if (!result.rowCount) return Response.json({ error: "O serviço já foi concluído ou não está disponível." }, { status: 409 });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await request.json();
  await dbQuery("DELETE FROM maintenance WHERE id=$1 AND user_id=$2", [id, userId]);
  return Response.json({ ok: true });
}

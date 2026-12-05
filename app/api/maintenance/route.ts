import { dbQuery } from "@/lib/db";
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
  const body = await request.json();
  await dbQuery("UPDATE maintenance SET done=$1 WHERE id=$2 AND user_id=$3", [Boolean(body.done), body.id, userId]);
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await request.json();
  await dbQuery("DELETE FROM maintenance WHERE id=$1 AND user_id=$2", [id, userId]);
  return Response.json({ ok: true });
}

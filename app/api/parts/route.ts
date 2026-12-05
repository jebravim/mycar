import { dbQuery } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json();
  if (!body.name || !body.url) return Response.json({ error: "Nome e link são obrigatórios" }, { status: 400 });
  const result = await dbQuery<{ id: string }>(
    `INSERT INTO parts (user_id,name,url,price,store,image_url,notes,price_source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [userId, String(body.name).slice(0,160), String(body.url).slice(0,2000), Math.max(0,Number(body.price)||0), String(body.store||"").slice(0,100), String(body.image||"").slice(0,2000), String(body.notes||"").slice(0,500), body.priceSource === "automatic" ? "automatic" : "manual"]
  );
  return Response.json({ id: result.rows[0].id }, { status: 201 });
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await request.json();
  await dbQuery("DELETE FROM parts WHERE id=$1 AND user_id=$2", [id, userId]);
  return Response.json({ ok: true });
}

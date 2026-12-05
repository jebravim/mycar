import { dbQuery } from "@/lib/db";
import { parsePartPrice, partPriceMessage } from "@/lib/part-price";
import { fetchProductPreview, productUrl } from "@/lib/product-preview";
import { requireUserId } from "@/lib/session";

export const maxDuration = 20;

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json();
  if (typeof body.name !== "string" || !body.name.trim()) return Response.json({ error: "Informe o nome da peça." }, { status: 400 });
  let url: string;
  try { url = productUrl(body.url).href; }
  catch { return Response.json({ error: "Informe o link público do produto." }, { status: 400 }); }
  const price = parsePartPrice(body.price);
  if (body.price !== undefined && body.price !== "" && body.price !== 0 && price === null) {
    return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
  }
  const result = await dbQuery<{ id: string }>(
    `INSERT INTO parts (user_id,name,url,price,store,image_url,notes,price_source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [userId, body.name.trim().slice(0,160), url, price ?? 0, String(body.store||"").slice(0,100), String(body.image||"").slice(0,2000), String(body.notes||"").slice(0,500), price !== null && body.priceSource === "automatic" ? "automatic" : "manual"]
  );
  return Response.json({ id: result.rows[0].id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !/^[0-9a-z_-]{1,80}$/i.test(body.id)) {
    return Response.json({ error: "Peça inválida." }, { status: 400 });
  }
  const id = body.id;
  if (body.action === "edit") {
    if (typeof body.expectedUrl !== "string") {
      return Response.json({ error: "Abra a edição novamente para atualizar essa peça." }, { status: 400 });
    }
    const changes: [column: string, value: string | number][] = [];
    for (const [field, column, maxLength] of [
      ["name", "name", 160], ["store", "store", 100], ["notes", "notes", 500], ["image", "image_url", 2000],
    ] as const) {
      if (!Object.hasOwn(body, field)) continue;
      const value = body[field];
      if (typeof value !== "string" || (field === "name" && !value.trim())) {
        return Response.json({ error: field === "name" ? "Informe o nome da peça." : "Os dados da peça são inválidos." }, { status: 400 });
      }
      if (field === "image" && value && !/^https?:\/\//i.test(value)) {
        return Response.json({ error: "O endereço da imagem não é válido." }, { status: 400 });
      }
      changes.push([column, (field === "name" ? value.trim() : value).slice(0, maxLength)]);
    }
    if (Object.hasOwn(body, "url")) {
      try { changes.push(["url", productUrl(body.url).href]); }
      catch { return Response.json({ error: "Informe o link público do produto." }, { status: 400 }); }
    }
    if (Object.hasOwn(body, "price")) {
      const price = body.price === 0 ? 0 : parsePartPrice(body.price);
      if (price === null) return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
      changes.push(["price", price], ["price_source", price > 0 && body.priceSource === "automatic" ? "automatic" : "manual"]);
    }
    if (!changes.length) return Response.json({ error: "Nenhuma alteração para salvar." }, { status: 400 });

    const assignments = changes.map(([column], index) => `${column} = $${index + 4}`).join(", ");
    const updated = await dbQuery(
      `UPDATE parts SET ${assignments}
       WHERE id::text = $1 AND user_id = $2 AND url = $3
       RETURNING id, name, url, price::float8 AS price, store, image_url AS image, notes, price_source`,
      [id, userId, body.expectedUrl, ...changes.map(([, value]) => value)],
    );
    if (!updated.rows[0]) return Response.json({ error: "A peça foi removida ou mudou de link. Abra a lista novamente." }, { status: 404 });
    return Response.json(updated.rows[0]);
  }
  if (body.action === "manual") {
    const price = parsePartPrice(body.price);
    if (price === null) return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
    const updated = await dbQuery<{ price: number; price_source: string }>(
      "UPDATE parts SET price = $3, price_source = 'manual' WHERE id::text = $1 AND user_id = $2 RETURNING price::float8, price_source",
      [id, userId, price],
    );
    if (!updated.rows[0]) return Response.json({ error: "Peça não encontrada." }, { status: 404 });
    return Response.json(updated.rows[0]);
  }
  if (body.action !== "refresh") return Response.json({ error: "Ação inválida." }, { status: 400 });

  const { rows: [part] } = await dbQuery<{ url: string; price: string | null; price_source: string }>(
    "SELECT url, price, price_source FROM parts WHERE id::text = $1 AND user_id = $2",
    [id, userId],
  );
  if (!part) return Response.json({ error: "Peça não encontrada." }, { status: 404 });
  let preview;
  try { preview = await fetchProductPreview(part.url); }
  catch { return Response.json({ error: "Não consegui consultar a loja agora. Tente novamente ou informe o preço." }, { status: 422 }); }
  if (preview.price === null) return Response.json({ error: partPriceMessage(preview.status) }, { status: 422 });

  const updated = await dbQuery<{ price: number; price_source: string }>(
    `UPDATE parts SET price = $3, price_source = 'automatic'
      WHERE id::text = $1 AND user_id = $2 AND url = $4
        AND price IS NOT DISTINCT FROM $5 AND price_source IS NOT DISTINCT FROM $6
      RETURNING price::float8, price_source`,
    [id, userId, preview.price, part.url, part.price, part.price_source],
  );
  if (!updated.rows[0]) return Response.json({ error: "A peça mudou durante a consulta. Tente novamente." }, { status: 409 });
  return Response.json(updated.rows[0]);
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await request.json();
  await dbQuery("DELETE FROM parts WHERE id=$1 AND user_id=$2", [id, userId]);
  return Response.json({ ok: true });
}

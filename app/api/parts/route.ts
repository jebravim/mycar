import { randomUUID } from "node:crypto";
import { dbQuery } from "@/lib/db";
import { parsePartPrice, partPriceMessage } from "@/lib/part-price";
import { fetchProductPreview, productUrl } from "@/lib/product-preview";
import { requireUserId } from "@/lib/session";
import { decodeJpeg, maxPartPhotoBytes } from "@/lib/uploaded-photo";
import { insultError } from "@/lib/content-language";

export const maxDuration = 20;
const invalidPhoto = () => Response.json({ error: "Não foi possível salvar a foto da peça. Escolha outra imagem." }, { status: 400 });

function optionalProductUrl(value: unknown) {
  if (value === undefined || value === null || (typeof value === "string" && !value.trim())) return "";
  return productUrl(value).href;
}

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.name !== "string" || !body.name.trim()) return Response.json({ error: "Informe o nome da peça." }, { status: 400 });
  if (typeof body.store !== "string" || !body.store.trim()) return Response.json({ error: "Informe o nome da loja ou da pessoa." }, { status: 400 });
  const languageError = insultError({ "o nome da peça": body.name, "o nome da loja ou da pessoa": body.store, "a observação": body.notes });
  if (languageError) return languageError;
  let url: string;
  try { url = optionalProductUrl(body.url); }
  catch { return Response.json({ error: "O link informado precisa ser um endereço público válido." }, { status: 400 }); }
  const price = parsePartPrice(body.price, { allowZero: true });
  if (price === null) {
    return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
  }
  const manualPhoto = decodeJpeg(body.manualPhoto, maxPartPhotoBytes);
  if (body.manualPhoto != null && !manualPhoto) return invalidPhoto();
  const result = await dbQuery<{ id: string }>(
    `INSERT INTO parts (user_id,name,url,price,store,image_url,notes,price_source,owned,price_recorded,manual_photo,manual_photo_version)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,$10,$11) RETURNING id`,
    [userId, body.name.trim().slice(0,160), url, price, body.store.trim().slice(0,100), String(body.image||"").slice(0,2000), String(body.notes||"").slice(0,500),
      url && price > 0 && body.priceSource === "automatic" ? "automatic" : "manual", body.owned === true,
      manualPhoto, manualPhoto ? randomUUID() : null]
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
  if (body.action === "owned") {
    if (typeof body.owned !== "boolean") return Response.json({ error: "Informe se você já tem a peça." }, { status: 400 });
    const updated = await dbQuery<{ owned: boolean }>(
      "UPDATE parts SET owned = $3 WHERE id::text = $1 AND user_id = $2 RETURNING owned",
      [id, userId, body.owned],
    );
    return updated.rows[0] ? Response.json(updated.rows[0]) : Response.json({ error: "Peça não encontrada." }, { status: 404 });
  }
  if (body.action === "edit") {
    if (typeof body.expectedUrl !== "string") {
      return Response.json({ error: "Abra a edição novamente para atualizar essa peça." }, { status: 400 });
    }
    const languageError = insultError({ "o nome da peça": body.name, "o nome da loja ou da pessoa": body.store, "a observação": body.notes });
    if (languageError) return languageError;
    const changes: [column: string, value: string | number | boolean | Buffer | null][] = [];
    for (const [field, column, maxLength] of [
      ["name", "name", 160], ["store", "store", 100], ["notes", "notes", 500], ["image", "image_url", 2000],
    ] as const) {
      if (!Object.hasOwn(body, field)) continue;
      const value = body[field];
      if (typeof value !== "string" || (field === "name" && !value.trim())) {
        return Response.json({ error: field === "name" ? "Informe o nome da peça." : "Os dados da peça são inválidos." }, { status: 400 });
      }
      if (field === "store" && !value.trim()) {
        return Response.json({ error: "Informe o nome da loja ou da pessoa." }, { status: 400 });
      }
      if (field === "image" && value && !/^https?:\/\//i.test(value)) {
        return Response.json({ error: "O endereço da imagem não é válido." }, { status: 400 });
      }
      changes.push([column, (field === "name" || field === "store" ? value.trim() : value).slice(0, maxLength)]);
    }
    if (Object.hasOwn(body, "manualPhoto")) {
      const photo = decodeJpeg(body.manualPhoto, maxPartPhotoBytes);
      if (body.manualPhoto !== null && !photo) return invalidPhoto();
      changes.push(["manual_photo", photo], ["manual_photo_version", photo ? randomUUID() : null]);
    }
    let url = body.expectedUrl;
    if (Object.hasOwn(body, "url")) {
      try { url = optionalProductUrl(body.url); }
      catch { return Response.json({ error: "O link informado precisa ser um endereço público válido." }, { status: 400 }); }
      changes.push(["url", url]);
    }
    if (Object.hasOwn(body, "owned")) {
      if (typeof body.owned !== "boolean") return Response.json({ error: "Informe se você já tem a peça." }, { status: 400 });
      changes.push(["owned", body.owned]);
    }
    if (Object.hasOwn(body, "price")) {
      const price = parsePartPrice(body.price, { allowZero: true });
      if (price === null) return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
      changes.push(["price", price], ["price_recorded", price > 0 || body.priceRecorded === true],
        ["price_source", url && price > 0 && body.priceSource === "automatic" ? "automatic" : "manual"]);
    } else if (!url && body.expectedUrl) {
      changes.push(["price_source", "manual"]);
    }
    if (!changes.length) return Response.json({ error: "Nenhuma alteração para salvar." }, { status: 400 });

    const assignments = changes.map(([column], index) => `${column} = $${index + 4}`).join(", ");
    const updated = await dbQuery(
      `UPDATE parts SET ${assignments}
       WHERE id::text = $1 AND user_id = $2 AND url = $3
       RETURNING id, name, url, price::float8 AS price, store, image_url AS image, notes, price_source, owned, price_recorded,
         manual_photo_version AS "manualPhotoVersion"`,
      [id, userId, body.expectedUrl, ...changes.map(([, value]) => value)],
    );
    if (!updated.rows[0]) return Response.json({ error: "A peça foi removida ou mudou de link. Abra a lista novamente." }, { status: 404 });
    return Response.json(updated.rows[0]);
  }
  if (body.action === "manual") {
    const price = parsePartPrice(body.price, { allowZero: true });
    if (price === null) return Response.json({ error: "Informe um preço válido em reais." }, { status: 400 });
    const updated = await dbQuery<{ price: number; price_source: string; price_recorded: boolean }>(
      "UPDATE parts SET price = $3, price_source = 'manual', price_recorded = TRUE WHERE id::text = $1 AND user_id = $2 RETURNING price::float8, price_source, price_recorded",
      [id, userId, price],
    );
    if (!updated.rows[0]) return Response.json({ error: "Peça não encontrada." }, { status: 404 });
    return Response.json(updated.rows[0]);
  }
  if (body.action !== "refresh") return Response.json({ error: "Ação inválida." }, { status: 400 });

  const { rows: [part] } = await dbQuery<{ url: string; price: string | null; price_source: string; price_recorded: boolean }>(
    "SELECT url, price, price_source, price_recorded FROM parts WHERE id::text = $1 AND user_id = $2",
    [id, userId],
  );
  if (!part) return Response.json({ error: "Peça não encontrada." }, { status: 404 });
  if (!part.url) return Response.json({ error: "Adicione um link à peça para consultar o preço da loja." }, { status: 422 });
  let preview;
  try { preview = await fetchProductPreview(part.url); }
  catch { return Response.json({ error: "Não consegui consultar a loja agora. Tente novamente ou informe o preço." }, { status: 422 }); }
  if (preview.price === null) return Response.json({ error: partPriceMessage(preview.status) }, { status: 422 });

  const updated = await dbQuery<{ price: number; price_source: string; price_recorded: boolean }>(
    `UPDATE parts SET price = $3, price_source = 'automatic', price_recorded = TRUE
      WHERE id::text = $1 AND user_id = $2 AND url = $4
        AND price IS NOT DISTINCT FROM $5 AND price_source IS NOT DISTINCT FROM $6 AND price_recorded = $7
      RETURNING price::float8, price_source, price_recorded`,
    [id, userId, preview.price, part.url, part.price, part.price_source, part.price_recorded],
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

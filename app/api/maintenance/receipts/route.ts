import { dbQuery } from "@/lib/db";
import { isServiceUuid, maxReceiptBytes, receiptContentType, type ServiceReceipt } from "@/lib/maintenance-details";
import { requireUserId } from "@/lib/session";
import { insultError } from "@/lib/content-language";

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado." }, { status: 401 });
  if (Number(request.headers.get("content-length")) > maxReceiptBytes + 32_000) {
    return Response.json({ error: "Escolha um arquivo de até 2,5 MB." }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const serviceId = form?.get("serviceId");
  const file = form?.get("file");
  if (!isServiceUuid(serviceId) || !file || typeof file === "string") {
    return Response.json({ error: "Escolha o serviço e o comprovante." }, { status: 400 });
  }
  if (file.size > maxReceiptBytes) return Response.json({ error: "Escolha um arquivo de até 2,5 MB." }, { status: 413 });
  const filename = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, "_").trim().slice(0, 150) || "Comprovante";
  const languageError = insultError({ "o nome do comprovante": filename });
  if (languageError) return languageError;
  const content = Buffer.from(await file.arrayBuffer());
  const contentType = receiptContentType(content);
  if (!contentType) return Response.json({ error: "Use um PDF ou uma imagem JPG, PNG ou WEBP." }, { status: 400 });
  const { rows } = await dbQuery<ServiceReceipt>(
    `INSERT INTO maintenance_receipts (maintenance_id,filename,content_type,content)
     SELECT id,$3,$4,$5 FROM maintenance WHERE id=$1 AND user_id=$2 AND done
     RETURNING id,filename,content_type AS "contentType"`,
    [serviceId, userId, filename, contentType, content],
  );
  return rows[0] ? Response.json(rows[0], { status: 201 })
    : Response.json({ error: "O comprovante precisa de um serviço concluído." }, { status: 404 });
}

export async function GET(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!isServiceUuid(id)) return Response.json({ error: "Comprovante inválido." }, { status: 400 });
  const { rows: [receipt] } = await dbQuery<{ filename: string; content_type: string; content: Buffer }>(
    `SELECT r.filename,r.content_type,r.content FROM maintenance_receipts r
     JOIN maintenance m ON m.id=r.maintenance_id
     WHERE r.id=$1 AND m.user_id=$2`, [id, userId],
  );
  if (!receipt) return Response.json({ error: "Comprovante indisponível." }, { status: 404 });
  const filename = encodeURIComponent(receipt.filename).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(receipt.content), { headers: {
    "Content-Type": receipt.content_type, "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!isServiceUuid(id)) return Response.json({ error: "Comprovante inválido." }, { status: 400 });
  const result = await dbQuery(
    `DELETE FROM maintenance_receipts r USING maintenance m
     WHERE r.id=$1 AND m.id=r.maintenance_id AND m.user_id=$2`, [id, userId],
  );
  return result.rowCount ? Response.json({ ok: true }) : Response.json({ error: "Comprovante indisponível." }, { status: 404 });
}

import { dbQuery } from "@/lib/db";
import { parseMaintenanceCompletion } from "@/lib/maintenance-completion";
import { isServiceUuid, servicePartIds, servicePlan } from "@/lib/maintenance-details";
import { requireUserId } from "@/lib/session";
import { insultError } from "@/lib/content-language";

const partSnapshot = `jsonb_build_object('id',p.id,'name',p.name,'price',p.price::float8,
  'priceRecorded',p.price_recorded OR p.price>0,'owned',p.owned)`;

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const plan = body && servicePlan(body);
  const partIds = servicePartIds(body?.partIds ?? []);
  if (!plan || !partIds) return Response.json({ error: "Confira os dados do serviço e as peças selecionadas." }, { status: 400 });
  const languageError = insultError({ "o nome do serviço": plan.title, "a categoria": plan.category, "as observações": plan.notes });
  if (languageError) return languageError;
  const result = await dbQuery<{ id: string }>(
    `WITH selected AS (
       SELECT COALESCE(jsonb_agg(${partSnapshot} ORDER BY p.name,p.id),'[]'::jsonb) AS items, count(*) AS total
       FROM parts p WHERE p.user_id=$1 AND p.id=ANY($8::uuid[])
     )
     INSERT INTO maintenance (user_id,title,scheduled_date,mileage,category,estimated_cost,notes,linked_parts)
     SELECT $1,$2,$3,$4,$5,$6,$7,items FROM selected WHERE total=cardinality($8::uuid[]) RETURNING id`,
    [userId, plan.title, plan.date, plan.mileage, plan.category, plan.cost, plan.notes, partIds],
  );
  return result.rows[0] ? Response.json({ id: result.rows[0].id }, { status: 201 })
    : Response.json({ error: "Uma das peças selecionadas não está disponível." }, { status: 409 });
}

export async function PATCH(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!isServiceUuid(body?.id)) {
    return Response.json({ error: "Serviço inválido" }, { status: 400 });
  }
  if (body.action === "edit") {
    const plan = servicePlan(body);
    const partIds = servicePartIds(body.partIds ?? []);
    if (!plan || !partIds) return Response.json({ error: "Confira os dados e as peças da manutenção." }, { status: 400 });
    const languageError = insultError({ "o nome do serviço": plan.title, "a categoria": plan.category, "as observações": plan.notes });
    if (languageError) return languageError;
    const result = await dbQuery(
      `WITH selected AS (
         SELECT p.id, ${partSnapshot} AS item FROM parts p WHERE p.user_id=$2 AND p.id=ANY($8::uuid[])
       )
       UPDATE maintenance m
       SET title=$3, scheduled_date=$4, mileage=$5, estimated_cost=$6, notes=$7,
         used_part_ids=ARRAY(SELECT old.id FROM unnest(m.used_part_ids) AS old(id) WHERE old.id=ANY($8::uuid[])),
         linked_parts=COALESCE((
           SELECT jsonb_agg(items.item ORDER BY items.item->>'name', items.id)
           FROM (
             SELECT id,item FROM selected
             UNION ALL
             SELECT (old.item->>'id')::uuid, old.item FROM jsonb_array_elements(m.linked_parts) AS old(item)
             WHERE (old.item->>'id')::uuid=ANY($8::uuid[])
               AND NOT EXISTS(SELECT 1 FROM selected WHERE id=(old.item->>'id')::uuid)
           ) AS items
         ), '[]'::jsonb)
       WHERE m.id=$1 AND m.user_id=$2 AND NOT m.done
         AND NOT EXISTS (
           SELECT 1 FROM unnest($8::uuid[]) AS requested(id)
           WHERE NOT EXISTS(SELECT 1 FROM selected WHERE id=requested.id)
             AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(m.linked_parts) AS old(item)
               WHERE (old.item->>'id')::uuid=requested.id)
         )
       RETURNING m.id`,
      [body.id, userId, plan.title, plan.date, plan.mileage, plan.cost, plan.notes, partIds],
    );
    return result.rowCount ? Response.json({ ok: true })
      : Response.json({ error: "O serviço já foi concluído ou uma das peças ficou indisponível." }, { status: 409 });
  }
  if (typeof body.done !== "boolean") return Response.json({ error: "Serviço inválido" }, { status: 400 });
  if (!body.done || !Object.hasOwn(body, "completedDate")) {
    const result = await dbQuery("UPDATE maintenance SET done=$1 WHERE id=$2 AND user_id=$3", [body.done, body.id, userId]);
    return result.rowCount ? Response.json({ ok: true }) : Response.json({ error: "Serviço não encontrado" }, { status: 404 });
  }
  const completion = parseMaintenanceCompletion(body);
  const usedPartIds = Object.hasOwn(body, "usedPartIds") ? servicePartIds(body.usedPartIds) : undefined;
  if (!completion || usedPartIds === null) return Response.json({ error: "Confira a data, a quilometragem, o valor e as peças usadas." }, { status: 400 });
  const result = await dbQuery(
    `WITH completed AS (
       UPDATE maintenance
       SET done=TRUE, completed_date=$3, completed_mileage=$4, paid_cost=$5, is_oil_change=$6,
         used_part_ids=COALESCE($7::uuid[],used_part_ids)
       WHERE id=$1 AND user_id=$2 AND (NOT done OR completed_date IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM unnest($7::uuid[]) AS requested(id)
           WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(linked_parts) AS linked(item)
             WHERE (linked.item->>'id')::uuid=requested.id)
         )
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
    [body.id, userId, completion.completedDate, completion.completedMileage, completion.paidCost, completion.isOilChange, usedPartIds ?? null],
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

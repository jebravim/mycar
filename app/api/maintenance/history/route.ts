import { dbQuery } from "@/lib/db";
import { maintenanceHistoryPdf, type MaintenanceHistoryRow } from "@/lib/maintenance-history-pdf";
import { requireUserId } from "@/lib/session";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado." }, { status: 401 });
  const [vehicle, history] = await Promise.all([
    dbQuery<{ label: string }>("SELECT concat_ws(' ', NULLIF(brand,''), NULLIF(model,''), year) AS label FROM vehicles WHERE user_id=$1", [userId]),
    dbQuery<MaintenanceHistoryRow>(
      `SELECT m.title, m.completed_date::text AS date, m.completed_mileage AS mileage, m.paid_cost::float8 AS cost, m.notes,
       ARRAY(SELECT linked.item->>'name' FROM jsonb_array_elements(m.linked_parts) AS linked(item)
         WHERE (linked.item->>'id')::uuid=ANY(m.used_part_ids)) AS "usedParts",
       ARRAY(SELECT r.filename FROM maintenance_receipts r WHERE r.maintenance_id=m.id ORDER BY r.created_at,r.id) AS receipts
       FROM maintenance m WHERE m.user_id=$1 AND m.done ORDER BY m.completed_date DESC NULLS LAST,m.scheduled_date DESC,m.created_at DESC`,
      [userId],
    ),
  ]);
  const pdf = await maintenanceHistoryPdf(vehicle.rows[0]?.label ?? "", history.rows);
  return new Response(new Uint8Array(pdf), { headers: {
    "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="historico-mycar.pdf"',
    "Cache-Control": "private, no-store",
  } });
}

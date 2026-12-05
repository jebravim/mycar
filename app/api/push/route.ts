import { dbQuery } from "@/lib/db";
import { browserPushEndpoint, parsePushSubscription } from "@/lib/push";
import { requireUserId } from "@/lib/session";

export async function GET() {
  if (!(await requireUserId())) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const publicKey = process.env.PUSH_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey || !process.env.PUSH_VAPID_PRIVATE_KEY?.trim()) {
    return Response.json({ error: "Os avisos push estão indisponíveis no momento." }, { status: 503 });
  }
  return Response.json({ publicKey }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const subscription = parsePushSubscription(body);
  const kind = body?.kind ?? "maintenance";
  if (!subscription || !["maintenance", "community"].includes(kind)) {
    return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  }
  await dbQuery(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, maintenance_alerts, community_replies)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
       maintenance_alerts = EXCLUDED.maintenance_alerts OR
         (push_subscriptions.user_id = EXCLUDED.user_id AND push_subscriptions.maintenance_alerts),
       community_replies = EXCLUDED.community_replies OR
         (push_subscriptions.user_id = EXCLUDED.user_id AND push_subscriptions.community_replies),
       last_sent_on = CASE WHEN push_subscriptions.user_id = EXCLUDED.user_id
         THEN push_subscriptions.last_sent_on ELSE NULL END`,
    [subscription.endpoint, userId, subscription.p256dh, subscription.auth, kind === "maintenance", kind === "community"],
  );
  return Response.json({ ok: true });
}

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const endpoint = browserPushEndpoint(body?.endpoint);
  const kind = body?.kind ?? "maintenance";
  if (!endpoint || !["maintenance", "community"].includes(kind)) return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  const { rows } = await dbQuery<{ active: boolean }>(
    "SELECT CASE WHEN $3 THEN community_replies ELSE maintenance_alerts END AS active FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2",
    [endpoint, userId, kind === "community"],
  );
  return Response.json({ active: rows[0]?.active ?? false }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const endpoint = browserPushEndpoint(body?.endpoint);
  if (!endpoint || !["maintenance", "community"].includes(body?.kind)) {
    return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  }
  await dbQuery(`UPDATE push_subscriptions
    SET maintenance_alerts=maintenance_alerts AND NOT $3::boolean, community_replies=community_replies AND $3::boolean
    WHERE endpoint=$1 AND user_id=$2`, [endpoint, userId, body.kind === "maintenance"]);
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const endpoint = browserPushEndpoint(body?.endpoint);
  if (!endpoint) return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  await dbQuery("DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2", [endpoint, userId]);
  return Response.json({ ok: true });
}

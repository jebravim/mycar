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
  const subscription = parsePushSubscription(await request.json().catch(() => null));
  if (!subscription) return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  await dbQuery(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
       last_sent_on = CASE WHEN push_subscriptions.user_id = EXCLUDED.user_id
         THEN push_subscriptions.last_sent_on ELSE NULL END`,
    [subscription.endpoint, userId, subscription.p256dh, subscription.auth],
  );
  return Response.json({ ok: true });
}

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const endpoint = browserPushEndpoint(body?.endpoint);
  if (!endpoint) return Response.json({ error: "Inscrição de notificações inválida." }, { status: 400 });
  const result = await dbQuery("SELECT 1 FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2", [endpoint, userId]);
  return Response.json({ active: Boolean(result.rowCount) }, { headers: { "Cache-Control": "private, no-store" } });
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

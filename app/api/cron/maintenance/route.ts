import { timingSafeEqual } from "node:crypto";
import { sendNotification } from "web-push";
import { dbQuery } from "@/lib/db";
import { browserPushEndpoint } from "@/lib/push";

export const maxDuration = 60;

type Reminder = {
  endpoint: string; user_id: string; p256dh: string; auth: string; service_id: string | null;
  is_oil: boolean; overdue: boolean;
};

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

const claimReminders = `
  WITH clock AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS today),
  eligible AS (
    SELECT subscription.endpoint, clock.today, due.service_id, due.is_oil, due.overdue
    FROM push_subscriptions AS subscription
    CROSS JOIN clock
    LEFT JOIN vehicles AS v ON v.user_id = subscription.user_id
    CROSS JOIN LATERAL (
      SELECT candidate.* FROM (
        SELECT m.id::text AS service_id, FALSE AS is_oil, m.scheduled_date AS date,
          (m.scheduled_date < clock.today OR (m.mileage > 0 AND m.mileage <= v.mileage)) AS overdue
        FROM maintenance AS m
        WHERE m.user_id = subscription.user_id AND NOT m.done AND (
          m.scheduled_date <= clock.today + COALESCE(v.notification_days_before, 7)
          OR (m.mileage > 0 AND m.mileage::bigint - v.mileage <= 500)
        )
        UNION ALL
        SELECT NULL, TRUE, deadline.date,
          (COALESCE(deadline.date < clock.today, FALSE) OR COALESCE(deadline.km <= v.mileage, FALSE))
        FROM LATERAL (
          SELECT (v.last_oil_change_date + make_interval(months => v.oil_change_months))::date AS date,
            v.last_oil_change_mileage::bigint + v.oil_change_km AS km
        ) AS deadline
        WHERE deadline.date <= clock.today + v.notification_days_before OR deadline.km - v.mileage <= 500
      ) AS candidate
      ORDER BY overdue DESC NULLS LAST, date NULLS LAST, service_id LIMIT 1
    ) AS due
    WHERE subscription.maintenance_alerts AND subscription.last_sent_on IS DISTINCT FROM clock.today
      AND NOT EXISTS (SELECT 1 FROM mycar_account_restrictions r WHERE r.user_id::text=subscription.user_id AND r.banned)
    ORDER BY subscription.last_sent_on NULLS FIRST, subscription.endpoint
    LIMIT 60
    FOR UPDATE OF subscription SKIP LOCKED
  )
  UPDATE push_subscriptions AS subscription SET last_sent_on = eligible.today
  FROM eligible WHERE subscription.endpoint = eligible.endpoint
  RETURNING subscription.endpoint, subscription.user_id, subscription.p256dh, subscription.auth,
    eligible.service_id, eligible.is_oil, eligible.overdue`;

export async function GET(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const publicKey = process.env.PUSH_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.PUSH_VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return Response.json({ error: "Web Push indisponível" }, { status: 503 });
  const origin = "https://mycar-br.vercel.app";
  const { rows } = await dbQuery<Reminder>(claimReminders);
  let sent = 0;
  let expired = 0;
  let failed = 0;

  for (let offset = 0; offset < rows.length; offset += 10) {
    await Promise.all(rows.slice(offset, offset + 10).map(async reminder => {
      const endpoint = browserPushEndpoint(reminder.endpoint);
      if (!endpoint) { failed++; return; }
      const url = reminder.is_oil ? "/dashboard?view=garagem#dados-oleo"
        : "/dashboard?view=manutencoes&service=" + reminder.service_id;
      const subject = reminder.is_oil ? "Troca de óleo" : "Manutenção";
      try {
        await sendNotification({ endpoint, keys: { p256dh: reminder.p256dh, auth: reminder.auth } },
          JSON.stringify({ title: "MyCar", body: `${subject} ${reminder.overdue ? "em atraso." : "se aproximando."}`, url }),
          { vapidDetails: { subject: origin, publicKey, privateKey }, TTL: 43_200, timeout: 6_000 });
        sent++;
      } catch (error) {
        const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : 0;
        if (status === 404 || status === 410) {
          await dbQuery("DELETE FROM push_subscriptions WHERE endpoint=$1 AND user_id=$2 AND p256dh=$3 AND auth=$4",
            [endpoint, reminder.user_id, reminder.p256dh, reminder.auth]);
          expired++;
        } else {
          failed++;
        }
      }
    }));
  }
  return Response.json({ sent, expired, failed });
}

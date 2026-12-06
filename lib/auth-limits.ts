
import { createHmac } from "node:crypto";
import { ipAddress } from "@vercel/functions";
import { dbQuery } from "@/lib/db";

const limits: Record<string, [number, number, number]> = {
  "sign-in/email": [600, 12, 60],
  "sign-up/email": [3600, 5, 25],
  "email-otp/send-verification-otp": [900, 5, 30],
  "email-otp/verify-email": [900, 12, 60],
  "email-otp/request-password-reset": [900, 5, 30],
  "email-otp/reset-password": [900, 12, 60],
  "send-verification-email": [900, 5, 30],
  "request-password-reset": [900, 5, 30],
  "reset-password": [900, 10, 45],
};

export function normalizedEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@\u0000]+@[^\s@\u0000]+\.[^\s@\u0000]+$/.test(email) ? email : null;
}

export async function limitAuthRequest(action: string, request: Request, email: string | null) {
  const options = Object.hasOwn(limits, action) ? limits[action] : null;
  if (!options) return null;

  const [windowSeconds, accountLimit, networkLimit] = options;
  const network = ipAddress(request);
  const inputs = [
    ...(email ? [{ label: "email", value: email, limit: accountLimit }] : []),
    ...(network ? [{ label: "ip", value: network, limit: networkLimit }] : []),
  ];
  if (inputs.length === 0) return null;
  const buckets = inputs.map(({ label, value }) => createHmac("sha256", process.env.NEON_AUTH_COOKIE_SECRET!)
    .update(JSON.stringify([action, label, value])).digest("hex"));
  const { rows } = await dbQuery<{ attempts: number; bucket: string }>(
    `INSERT INTO mycar_auth_limits (bucket,window_at,attempts)
     SELECT b,to_timestamp(floor(extract(epoch FROM now()) / $2::int) * $2::int),1
     FROM unnest($1::text[]) AS b ORDER BY b
     ON CONFLICT (bucket,window_at) DO UPDATE SET attempts=mycar_auth_limits.attempts+1
     RETURNING bucket,attempts`, [buckets, windowSeconds],
  );
  if (Math.random() < 0.02) {
    await dbQuery("DELETE FROM mycar_auth_limits WHERE window_at < now() - interval '1 day'");
  }
  if (!rows.some(row => row.attempts > inputs[buckets.indexOf(row.bucket)].limit)) return null;
  return Response.json({ code: "TOO_MANY_ATTEMPTS", message: "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente." }, {
    status: 429, headers: { "Retry-After": String(windowSeconds), "Cache-Control": "no-store" },
  });
}

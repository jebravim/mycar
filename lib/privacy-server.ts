import { createHmac, timingSafeEqual } from "node:crypto";
import { dbQuery } from "@/lib/db";
import type { LegalVersions } from "@/lib/privacy";

export const legalCookieName = "mycar_legal_signup";
const legalCookieLifetime = 60 * 60 * 24;

export async function privacyController() {
  const { rows: [controller] } = await dbQuery<{ name: string; email: string; cnpj: string | null; publishedAt: Date }>(
    'SELECT name,email,cnpj,published_at AS "publishedAt" FROM mycar_privacy_controller WHERE singleton',
  );
  return controller ?? null;
}

function signature(email: string, acceptedAt: number, versions: LegalVersions) {
  return createHmac("sha256", process.env.NEON_AUTH_COOKIE_SECRET!)
    .update(JSON.stringify(["mycar-legal", email.trim().toLowerCase(), versions.terms, versions.notice, acceptedAt]))
    .digest();
}

export function signupReceiptCookie(email: string, acceptedAt: number, versions: LegalVersions) {
  const proof = signature(email, acceptedAt, versions).toString("base64url");
  return `${legalCookieName}=${acceptedAt}.${proof}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${legalCookieLifetime}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

export function signupAcceptedAt(value: string | undefined, email: string, versions: LegalVersions) {
  if (!value || !/^\d{13}\.[\w-]{43}$/.test(value)) return null;
  const [timestamp, proof] = value.split(".");
  const acceptedAt = Number(timestamp);
  const age = Date.now() - acceptedAt;
  if (age < 0 || age > legalCookieLifetime * 1000) return null;
  return timingSafeEqual(Buffer.from(proof, "base64url"), signature(email, acceptedAt, versions)) ? new Date(acceptedAt) : null;
}

export function privacyJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function privateJsonRequest(request: Request) {
  return request.headers.get("content-type")?.split(";")[0] === "application/json"
    && !["cross-site", "same-site"].includes(request.headers.get("sec-fetch-site") ?? "");
}


import { createHash, randomBytes } from "node:crypto";
import { dbQuery } from "@/lib/db";
import { accountSession } from "@/lib/session";

export function setupCodeHash(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export function staffSetupCode() {
  const code = randomBytes(24).toString("base64url");
  return { code, hash: setupCodeHash(code) };
}

export function staffOrigin() {
  return process.env.MYCAR_STAFF_ORIGIN
    ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://mycar-br.vercel.app");
}

export function validStaffOrigin(request: Request) {
  return request.headers.get("origin") === staffOrigin();
}

export function staffJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function staffAccess() {
  const account = await accountSession();
  if (account.status !== "active") return null;
  if (!account.staffRole || !account.verified) return null;
  return { ...account, staffRole: account.staffRole };
}

export type StaffAccount = NonNullable<Awaited<ReturnType<typeof staffAccess>>>;

export async function staffUnlocked(account: StaffAccount) {
  const { rowCount } = await dbQuery(
    "SELECT 1 FROM mycar_staff_unlocks WHERE session_id=$1 AND user_id=$2 AND expires_at>now()",
    [account.sessionId, account.id],
  );
  return Boolean(rowCount);
}

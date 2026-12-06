
import { auth } from "@/lib/auth/server";
import { dbQuery } from "@/lib/db";

export async function accountSession() {
  const { data } = await auth.getSession();
  if (!data?.user?.id || !data.session?.id) return { status: "signed-out" } as const;
  const { rows: [account] } = await dbQuery<{
    email: string; name: string; verified: boolean; banned: boolean | null; revoked: boolean | null;
    suspendedUntil: Date | null; staffRole: "owner" | "moderator" | null;
  }>(
    `SELECT u.email,u.name,u."emailVerified" AS verified,r.banned,
       s."createdAt" <= r.revoked_before AS revoked,
       CASE WHEN r.suspended_until>now() THEN r.suspended_until END AS "suspendedUntil",
       t.role AS "staffRole"
     FROM neon_auth."session" s JOIN neon_auth."user" u ON u.id=s."userId"
     LEFT JOIN mycar_account_restrictions r ON r.user_id=u.id
     LEFT JOIN mycar_staff t ON t.user_id=u.id
     WHERE s.id=$1 AND u.id=$2 AND s."expiresAt">now()`, [data.session.id, data.user.id],
  );
  if (account?.banned) return { status: "banned" } as const;
  if (!account || account.revoked) return { status: "expired" } as const;
  if (!account.verified && process.env.MYCAR_REQUIRE_VERIFIED_EMAIL !== "false") {
    return { status: "unverified", email: account.email } as const;
  }
  return { status: "active", ...account, id: String(data.user.id), sessionId: String(data.session.id) } as const;
}

export type ActiveAccount = Extract<Awaited<ReturnType<typeof accountSession>>, { status: "active" }>;

export async function requireUserId() {
  const account = await accountSession();
  return account.status === "active" ? account.id : null;
}

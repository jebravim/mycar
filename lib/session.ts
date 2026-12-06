
import { auth } from "@/lib/auth/server";
import { dbQuery } from "@/lib/db";
import { legalVersions } from "@/lib/privacy";

const publicVersions = legalVersions(true);
const betaVersions = legalVersions(false);

export async function accountSession({ allowPendingLegal = false }: { allowPendingLegal?: boolean } = {}) {
  const { data } = await auth.getSession();
  if (!data?.user?.id || !data.session?.id) return { status: "signed-out" } as const;
  const { rows: [account] } = await dbQuery<{
    email: string; name: string; verified: boolean; banned: boolean | null; revoked: boolean | null;
    suspendedUntil: Date | null; staffRole: "owner" | "moderator" | null; legalRequired: boolean; legalPublished: boolean;
  }>(
    `WITH legal_mode AS (SELECT EXISTS (SELECT 1 FROM mycar_privacy_controller) AS published)
     SELECT u.email,u.name,u."emailVerified" AS verified,r.banned,
       s."createdAt" <= r.revoked_before AS revoked,
       CASE WHEN r.suspended_until>now() THEN r.suspended_until END AS "suspendedUntil",
       t.role AS "staffRole",
       p.published AS "legalPublished",
       NOT EXISTS (SELECT 1 FROM mycar_legal_receipts l WHERE l.user_id=u.id
         AND l.terms_version=CASE WHEN p.published THEN $3 ELSE $5 END
         AND l.notice_version=CASE WHEN p.published THEN $4 ELSE $6 END) AS "legalRequired"
     FROM neon_auth."session" s JOIN neon_auth."user" u ON u.id=s."userId"
     LEFT JOIN mycar_account_restrictions r ON r.user_id=u.id
     LEFT JOIN mycar_staff t ON t.user_id=u.id
     CROSS JOIN legal_mode p
     WHERE s.id=$1 AND u.id=$2 AND s."expiresAt">now()`,
    [data.session.id, data.user.id, publicVersions.terms, publicVersions.notice, betaVersions.terms, betaVersions.notice],
  );
  if (account?.banned) return { status: "banned" } as const;
  if (!account || account.revoked) return { status: "expired" } as const;
  if (!account.verified && process.env.MYCAR_REQUIRE_VERIFIED_EMAIL !== "false") {
    return { status: "unverified", email: account.email } as const;
  }
  if (account.legalRequired && !allowPendingLegal) return { status: "legal-required" } as const;
  return { status: "active", ...account, id: String(data.user.id), sessionId: String(data.session.id) } as const;
}

export type ActiveAccount = Extract<Awaited<ReturnType<typeof accountSession>>, { status: "active" }>;

export async function requireUserId() {
  const account = await accountSession();
  return account.status === "active" ? account.id : null;
}

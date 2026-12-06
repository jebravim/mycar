import { cookies } from "next/headers";
import { dbQuery } from "@/lib/db";
import { legalVersions, validLegalAcceptance } from "@/lib/privacy";
import { legalCookieName, privateJsonRequest, privacyJson, signupAcceptedAt } from "@/lib/privacy-server";
import { accountSession } from "@/lib/session";

export async function POST(request: Request) {
  if (!privateJsonRequest(request)) return privacyJson({ error: "Solicitação inválida." }, 403);
  const account = await accountSession({ allowPendingLegal: true });
  if (account.status !== "active" || !account.verified) return privacyJson({ error: "Entre com seu e-mail confirmado." }, 401);
  if (!account.legalRequired) return privacyJson({ accepted: true });

  const versions = legalVersions(account.legalPublished);
  const input = await request.json().catch(() => null);
  const cookieStore = await cookies();
  const fromSignup = input?.signup === true;
  const acceptedAt = fromSignup ? signupAcceptedAt(cookieStore.get(legalCookieName)?.value, account.email, versions) : new Date();
  if (!acceptedAt || (!fromSignup && !validLegalAcceptance(input, versions))) {
    return privacyJson({ error: "Leia os documentos atuais e confirme os campos." }, 422);
  }

  await dbQuery(
    `INSERT INTO mycar_legal_receipts (user_id,terms_version,notice_version,accepted_at,source)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id,terms_version,notice_version) DO NOTHING`,
    [account.id, versions.terms, versions.notice, acceptedAt, fromSignup ? "signup" : "account"],
  );
  cookieStore.delete(legalCookieName);
  return privacyJson({ accepted: true });
}

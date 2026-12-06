import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { accountSession } from "@/lib/session";
import { legalDestination, legalVersions } from "@/lib/privacy";
import { agreementDocuments } from "@/app/legal-documents";
import { legalCookieName, privacyController, signupAcceptedAt } from "@/lib/privacy-server";
import AcceptanceForm from "./acceptance-form";

export default async function AcceptancePage({ searchParams }: { searchParams: Promise<{ destino?: string }> }) {
  await connection();
  const destination = legalDestination((await searchParams).destino);
  const account = await accountSession({ allowPendingLegal: true });
  if (account.status !== "active") redirect("/");
  if (!account.legalRequired) redirect(destination);
  const proof = (await cookies()).get(legalCookieName)?.value;
  const controller = await privacyController();
  const versions = legalVersions(Boolean(controller));
  return <AcceptanceForm destination={destination} pendingSignup={Boolean(signupAcceptedAt(proof, account.email, versions))}
    documents={agreementDocuments(controller)} versions={versions} />;
}

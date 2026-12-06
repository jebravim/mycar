
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { dbQuery } from "@/lib/db";
import { accountSession } from "@/lib/session";
import { staffOrigin, staffUnlocked } from "@/lib/staff";
import ManagementPanel from "./management-panel";

export const metadata = { robots: { index: false, follow: false } };

export default async function ManagementPage() {
  await connection();
  const account = await accountSession({ allowPendingLegal: true });
  if (account.status !== "active") redirect("/?view=gestao");
  if (!account.staffRole) notFound();
  if (!account.verified) redirect("/?view=confirmar-email");
  if (account.legalRequired) redirect("/aceite?destino=%2Fgestao");

  const [key, unlocked] = await Promise.all([
    dbQuery("SELECT 1 FROM mycar_staff_keys WHERE user_id=$1", [account.id]),
    staffUnlocked({ ...account, staffRole: account.staffRole }),
  ]);
  return <ManagementPanel displayName={account.name} owner={account.staffRole === "owner"}
    registered={Boolean(key.rowCount)} initialUnlocked={unlocked} origin={staffOrigin()} />;
}

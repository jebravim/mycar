
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { accountSession } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const account = await accountSession();
  if (account.status === "legal-required") redirect("/aceite");
  if (account.status !== "active") redirect("/");
  return children;
}

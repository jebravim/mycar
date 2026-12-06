
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { accountSession } from "@/lib/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  await connection();
  if ((await accountSession()).status !== "active") redirect("/");
  return children;
}

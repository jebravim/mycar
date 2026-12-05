import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import LoginForm from "./login-form";

export default async function HomePage() {
  const cookieStore = await cookies();
  if (cookieStore.has(NEON_AUTH_SESSION_COOKIE_NAME) && await requireUserId()) {
    redirect("/dashboard");
  }

  return <LoginForm />;
}

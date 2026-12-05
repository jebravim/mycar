import { auth } from "@/lib/auth/server";

export async function requireUserId() {
  const { data: session } = await auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return null;
  return String(userId);
}

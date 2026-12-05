import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import { communityDiscussionUrl, isCommunityId } from "@/lib/community";
import LoginForm from "./login-form";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const cookieStore = await cookies();
  const { view, post, comment } = await searchParams;
  const destination = view === "comunidade" && isCommunityId(post)
    ? communityDiscussionUrl({ postId: post, ...(isCommunityId(comment) ? { commentId: comment } : {}) })
    : "/dashboard";
  if (cookieStore.has(NEON_AUTH_SESSION_COOKIE_NAME) && await requireUserId()) {
    redirect(destination);
  }

  return <LoginForm destination={destination}/>;
}

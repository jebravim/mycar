
import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountSession } from "@/lib/session";
import { communityDiscussionUrl, isCommunityId } from "@/lib/community";
import { privacyController } from "@/lib/privacy-server";
import { legalVersions } from "@/lib/privacy";
import { agreementDocuments } from "./legal-documents";
import LoginForm from "./login-form";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const cookieStore = await cookies();
  const { view, post, comment, token, error } = await searchParams;
  const discussion = view === "comunidade" && isCommunityId(post)
    ? { postId: post, ...(isCommunityId(comment) ? { commentId: comment } : {}) } : null;
  const destination = discussion ? communityDiscussionUrl(discussion)
    : view === "gestao" ? "/gestao" : view === "privacidade-pedidos" ? "/privacidade/pedidos" : "/dashboard";
  const resetToken = typeof token === "string" && /^[\w-]{12,256}$/.test(token) ? token : "";
  const invalidReset = error === "INVALID_TOKEN" || (token !== undefined && !resetToken);
  const account = cookieStore.has(NEON_AUTH_SESSION_COOKIE_NAME) ? await accountSession() : null;
  if (account?.status === "active" && !resetToken && !invalidReset && view !== "confirmar-email") redirect(destination);
  if (account?.status === "legal-required" && !resetToken && !invalidReset) {
    if (view === "privacidade-pedidos") redirect(destination);
    redirect("/aceite?destino=" + encodeURIComponent(destination));
  }
  const controller = await privacyController();

  return <LoginForm destination={discussion ? communityDiscussionUrl(discussion, "login") : destination}
    sharedPost={Boolean(discussion)} resetToken={resetToken} invalidReset={invalidReset}
    access={account?.status === "legal-required" ? undefined : account?.status} documents={agreementDocuments(controller)} versions={legalVersions(Boolean(controller))} verificationEmail={account?.status === "unverified" || (view === "confirmar-email" && account?.status === "active") ? account.email : ""} />;
}

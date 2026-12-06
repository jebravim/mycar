
import { auth } from "@/lib/auth/server";
import { insultMessage } from "@/lib/content-language";
import { limitAuthRequest, normalizedEmail } from "@/lib/auth-limits";
import { legalVersions, validLegalAcceptance } from "@/lib/privacy";
import { privacyController, signupReceiptCookie } from "@/lib/privacy-server";

const handlers = auth.handler();
export const { GET, PUT, DELETE, PATCH } = handlers;

export async function POST(...args: Parameters<typeof handlers.POST>) {
  const [request, context] = args;
  const { path } = await context.params;
  const action = path.join("/");
  const contentType = request.headers.get("content-type") ?? "";
  const fields = contentType.includes("form")
    ? await request.clone().formData().catch(() => null)
    : await request.clone().json().catch(() => null);
  const email = normalizedEmail(fields instanceof FormData ? fields.get("email") : fields?.email);
  const limited = await limitAuthRequest(action, request, email);
  if (limited) return limited;
  if (action === "sign-up/email" || action === "update-user") {
    const name = fields instanceof FormData ? fields.get("name") : fields?.name;
    const message = insultMessage({ "seu nome": name });
    if (message) return Response.json({ code: "INAPPROPRIATE_LANGUAGE", message }, { status: 422 });
  }
  if (action !== "sign-up/email") return handlers.POST(...args);

  const versions = legalVersions(Boolean(await privacyController()));
  if (!email || !validLegalAcceptance({
    terms: request.headers.get("x-mycar-terms"),
    notice: request.headers.get("x-mycar-notice"),
    adult: request.headers.get("x-mycar-adult") === "yes",
    termsRead: request.headers.get("x-mycar-terms-read") === "yes",
    noticeRead: request.headers.get("x-mycar-notice-read") === "yes",
  }, versions)) {
    return Response.json({ code: "LEGAL_ACCEPTANCE_REQUIRED", message: "Leia os documentos e confirme os dois campos para criar a conta." }, { status: 422 });
  }

  const acceptedAt = Date.now();
  const response = await handlers.POST(...args);
  if (!response.ok) return response;
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", signupReceiptCookie(email, acceptedAt, versions));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

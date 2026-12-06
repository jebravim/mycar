
import { auth } from "@/lib/auth/server";
import { insultMessage } from "@/lib/content-language";
import { limitAuthRequest, normalizedEmail } from "@/lib/auth-limits";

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
  return handlers.POST(...args);
}

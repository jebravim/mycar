import { auth } from "@/lib/auth/server";
import { insultMessage } from "@/lib/content-language";

const handlers = auth.handler();
export const { GET, PUT, DELETE, PATCH } = handlers;

export async function POST(...args: Parameters<typeof handlers.POST>) {
  const [request, context] = args;
  const { path } = await context.params;
  const action = path.join("/");
  if (action === "sign-up/email" || action === "update-user") {
    const contentType = request.headers.get("content-type") ?? "";
    const name = contentType.includes("form")
      ? (await request.clone().formData().catch(() => null))?.get("name")
      : (await request.clone().json().catch(() => null))?.name;
    const message = insultMessage({ "seu nome": name });
    if (message) return Response.json({ code: "INAPPROPRIATE_LANGUAGE", message }, { status: 422 });
  }
  return handlers.POST(...args);
}

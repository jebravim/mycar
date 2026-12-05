import { fetchProductPreview } from "@/lib/product-preview";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 20;

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  try {
    const body = await request.json();
    return Response.json(await fetchProductPreview(body.url));
  } catch {
    return Response.json({ error: "Não consegui consultar esse link agora. Você pode informar o preço manualmente." }, { status: 422 });
  }
}

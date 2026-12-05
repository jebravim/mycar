import { unstable_cache } from "next/cache";
import { lookupMotulOil, readMotulGuide } from "@/lib/motul-oil";
import { isMotulCatalogId, type OilLookupResponse } from "@/lib/oil-lookup";
import { resolveMotulGuide } from "@/lib/motul-catalog";
import { requireUserId } from "@/lib/session";

const readGuide = unstable_cache(readMotulGuide, ["motul-br-engine-oils-v1"], { revalidate: 86_400 });
export const maxDuration = 25;

export async function GET(request: Request) {
  if (!(await requireUserId())) {
    return Response.json({ error: "Não autorizado" }, { status: 401 });
  }

  const params = new URL(request.url).searchParams;
  const guideId = params.get("motulGuideId");
  const identity = {
    brand: (params.get("brand") ?? "").slice(0, 60),
    model: (params.get("model") ?? "").slice(0, 80),
    year: (params.get("year") ?? "").slice(0, 12),
    engine: (params.get("engine") ?? "").slice(0, 80),
    fuel: (params.get("fuel") ?? "").slice(0, 30),
    motulGuideId: isMotulCatalogId(guideId) ? guideId : null,
  };
  const motul = await lookupMotulOil(identity, readGuide, resolveMotulGuide);
  // Keep the response envelope compatible with dashboard tabs open before this update.
  const result: OilLookupResponse = motul
    ? { status: "uncovered", message: "", motul }
    : { status: "incomplete", message: "Cadastre a marca, o modelo e o ano para consultar o Guia Motul Brasil." };

  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

import { isMotulCatalogId } from "@/lib/oil-lookup";
import { motulBrands, motulEngines, motulModels } from "@/lib/motul-catalog";
import { requireUserId } from "@/lib/session";

export async function GET(request: Request) {
  if (!(await requireUserId())) return Response.json({ error: "Não autorizado" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const brand = params.get("brand");
  const year = params.get("year");
  const model = params.get("model");
  if ((model && !isMotulCatalogId(model)) || (brand && (!isMotulCatalogId(brand) || !/^(19|20|21)\d{2}$/.test(year ?? "")))) {
    return Response.json({ error: "Seleção inválida." }, { status: 400 });
  }
  try {
    const options = model ? await motulEngines(model) : brand && year ? await motulModels(brand, year) : await motulBrands();
    return Response.json({ options }, { headers: { "Cache-Control": "private, max-age=1800" } });
  } catch {
    return Response.json({ error: "O catálogo da Motul está indisponível. Tente novamente." }, { status: 502 });
  }
}

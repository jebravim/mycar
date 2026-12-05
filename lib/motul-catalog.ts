import { unstable_cache } from "next/cache";
import { isMotulCatalogId, MOTUL_GUIDE_URL, normalizeVehicleText, type MotulBrand, type MotulCatalogOption, type OilIdentity } from "./oil-lookup";
import type { Guide, GuideResolution } from "./motul-oil";

const catalogOrigin = "https://gateway-apim.motul.com/oil-advisor";
const validYear = /^(19|20|21)\d{2}$/;

function catalogOption(value: unknown): value is MotulCatalogOption {
  return value !== null && typeof value === "object" && "id" in value && isMotulCatalogId(value.id)
    && "name" in value && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 80;
}

async function readCatalog(path: string, params: Record<string, string>, field: string) {
  const query = new URLSearchParams({ ...params, locale: "pt-BR", BU: "Brazil" });
  const response = await fetch(catalogOrigin + path + "?" + query, {
    headers: {
      Accept: "application/json", "Content-Type": "application/json",
      "Accept-Language": "pt-BR", Origin: new URL(MOTUL_GUIDE_URL).origin, Referer: MOTUL_GUIDE_URL,
    },
    redirect: "error", signal: AbortSignal.timeout(6_000),
  });
  if (!response.ok) throw new Error("Catálogo Motul indisponível");
  const data = await response.json();
  if (!Array.isArray(data[field])) throw new Error("Resposta inválida do catálogo Motul");
  return (data[field] as unknown[]).filter(catalogOption).slice(0, 800);
}

export const motulBrands = unstable_cache(async (): Promise<MotulBrand[]> => {
  const brands = await readCatalog("/vehicle-brands", { categoryId: "CAR" }, "brands");
  return brands.map(brand => ({ id: brand.id, name: brand.name,
    years: "years" in brand && Array.isArray(brand.years)
      ? brand.years.filter((year): year is string => typeof year === "string" && validYear.test(year))
      : [],
  })).filter(brand => brand.years.length > 0).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}, ["motul-car-brands-v1"], { revalidate: 86_400 });

export const motulModels = unstable_cache((id: string, year: string) =>
  readCatalog("/vehicle-models", { vehicleBrandId: id, year }, "models"),
["motul-car-models-v1"], { revalidate: 86_400 });

export const motulEngines = unstable_cache((id: string) =>
  readCatalog("/vehicle-types", { vehicleModelId: id }, "types"),
["motul-car-engines-v1"], { revalidate: 86_400 });

export async function resolveMotulGuide(identity: OilIdentity): Promise<GuideResolution> {
  const year = String(identity.year ?? "");
  if (!validYear.test(year)) return {};
  const brandName = normalizeVehicleText(identity.brand);
  const brands = await motulBrands();
  const brand = brands.find(item => item.years.includes(year) && (
    normalizeVehicleText(item.name) === brandName
    || normalizeVehicleText(item.name).replace(/\s+\(.*\)$/, "") === brandName
    || (brandName === "gm" && normalizeVehicleText(item.name) === "chevrolet (gm)")
  ));
  if (!brand) return {};
  const models = await motulModels(brand.id, year);
  const model = models.find(item => normalizeVehicleText(item.name) === normalizeVehicleText(identity.model));
  if (!model) return {};
  const engines = await motulEngines(model.id);
  if (!engines.length) return {};
  const entered = normalizeVehicleText(identity.engine);
  const matchedEngine = identity.motulGuideId
    ? engines.find(item => item.id === identity.motulGuideId && normalizeVehicleText(item.name) === entered)
    : engines.find(item => normalizeVehicleText(item.name) === entered);
  const ambiguous = !identity.motulGuideId && /^\d(?:\.\d)?$/.test(entered)
    && engines.filter(item => normalizeVehicleText(item.name).startsWith(entered)).length > 1;
  if (!matchedEngine || ambiguous) return { prompt: "Selecione o motor correspondente no Guia Motul da Garagem." };
  const fuel = normalizeVehicleText(identity.fuel);
  const dieselEngine = /\b(diesel|tdi|hdi|dci|mjet|multijet|crdi)\b/.test(entered);
  if (fuel && fuel !== "diesel" && dieselEngine || fuel === "diesel" && /\b(flex|gasolina|tfsi|tsi|etanol)\b/.test(entered)) {
    return { prompt: "Confira o combustível e selecione o motor correspondente na Garagem." };
  }
  const version = matchedEngine.name;
  const guide: Guide = {
    id: matchedEngine.id, model: model.name, year: Number(year), version,
    vehicle: `${brand.name} ${model.name} ${year} · ${version}`,
  };
  return { guide };
}

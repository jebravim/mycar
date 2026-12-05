import { load } from "cheerio/slim";
import { matchOnixEngine, MOTUL_GUIDE_URL, normalizeVehicleText, type MotulOilLookup, type MotulProduct, type OilIdentity } from "./oil-lookup.ts";

export type Guide = { id: string; model: string; year: number; version: string; vehicle: string };
export type GuideResolution = { guide?: Guide; prompt?: string };

const audi16: Guide = {
  id: "eyJpZCI6ImV5SnBaQ0k2T1RrME9Dd2lZeUk2SWpFaUxDSnRJam8yTkRjNUxDSjVJam9pTWpBeE1TSjkiLCJwcm92aWRlcklkIjoxfQ",
  model: "A3", year: 2011, version: "1.6", vehicle: "Audi A3 2011 · 1.6",
};
const audi20: Guide = {
  id: "eyJpZCI6ImV5SnBaQ0k2T1RrME5pd2lZeUk2SWpFaUxDSnRJam8yTkRjNUxDSjVJam9pTWpBeE1TSjkiLCJwcm92aWRlcklkIjoxfQ",
  model: "A3", year: 2011, version: "2.0 TFSI", vehicle: "Audi A3 2011 · 2.0 TFSI",
};
const onixAspirated: Guide = {
  id: "eyJpZCI6ImV5SnBaQ0k2TVRNeU56QXNJbU1pT2lJeElpd2liU0k2TnpnM01Td2llU0k2SWpJd01qTWlmUSIsInByb3ZpZGVySWQiOjF9",
  model: "Onix", year: 2023, version: "1.0", vehicle: "Chevrolet Onix 2023 · 1.0 aspirado",
};
const onixTurbo: Guide = {
  id: "eyJpZCI6ImV5SnBaQ0k2TVRNeU5qa3NJbU1pT2lJeElpd2liU0k2TnpnM01Td2llU0k2SWpJd01qTWlmUSIsInByb3ZpZGVySWQiOjF9",
  model: "Onix", year: 2023, version: "1.0 Turbo", vehicle: "Chevrolet Onix 2023 · 1.0 turbo",
};

export function parseMotulProducts(html: string, guide: Pick<Guide, "model" | "year" | "version">): MotulProduct[] {
  const $ = load(html);
  const main = $("main").first();
  const vehicleValue = (label: string) => {
    const marker = main.find("span").filter((_, element) =>
      $(element).text().trim().replace(/:$/, "") === label).first();
    return normalizeVehicleText(marker.parent().text().trim().slice(label.length).replace(/^\s*:\s*/, ""));
  };
  if (vehicleValue("Modelo") !== normalizeVehicleText(guide.model + " (" + guide.year + ")")
    || vehicleValue("Tipo") !== normalizeVehicleText(guide.version)) return [];

  const engineButton = main.find("button[aria-controls]").filter((_, element) =>
    normalizeVehicleText($(element).text()) === "motor").first();
  const engineRegionId = engineButton.attr("aria-controls");
  if (!engineRegionId) return [];
  const engineSection = main.find('[role="region"]').filter((_, element) => $(element).attr("id") === engineRegionId).first();
  const products = new Map<string, MotulProduct>();
  for (const link of engineSection.find("a[href]").toArray()) {
    const name = $(link).text().trim().replace(/\s+/g, " ");
    const url = URL.parse($(link).attr("href") ?? "", MOTUL_GUIDE_URL);
    if (!/^MOTUL\b/i.test(name) || name.length > 140 || !url || url.origin !== new URL(MOTUL_GUIDE_URL).origin
      || !/^\/pt-BR\/products\/\d+\/?$/.test(url.pathname)) continue;
    const canonicalUrl = url.origin + url.pathname;
    if (!products.has(canonicalUrl)) products.set(canonicalUrl, { name, url: canonicalUrl });
  }
  return [...products.values()].slice(0, 8);
}

export async function readMotulGuide(guide: Guide) {
  const url = MOTUL_GUIDE_URL + "/recommendations/" + guide.id;
  const response = await fetch(url, {
    headers: { Accept: "text/html", "Accept-Language": "pt-BR" },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) throw new Error("Ficha Motul indisponível");
  const products = parseMotulProducts(await response.text(), guide);
  if (!products.length) throw new Error("Ficha Motul não confirmada");
  return products;
}

export async function lookupMotulOil(
  identity: OilIdentity, readGuide = readMotulGuide, resolve?: (identity: OilIdentity) => Promise<GuideResolution>,
): Promise<MotulOilLookup | undefined> {
  const brand = normalizeVehicleText(identity.brand);
  const model = normalizeVehicleText(identity.model);
  const year = Number(identity.year);
  const engine = normalizeVehicleText(identity.engine);
  const fuel = normalizeVehicleText(identity.fuel);
  if (!brand || !model || !year) return undefined;

  let guide: Guide | undefined;
  let prompt: string | undefined;
  if (brand === "audi" && model === "a3" && year === 2011 && (!fuel || fuel === "gasolina")) {
    if (engine === "1.6" || engine === "1.6 gasolina") guide = audi16;
    if (engine === "2.0 tfsi" || engine === "2.0 tfsi gasolina") guide = audi20;
    if (!engine || engine === "2.0" || engine === "2.0 turbo") prompt = "Informe na Garagem se o motor é 1.6 ou 2.0 TFSI.";
  }
  if (["chevrolet", "chevrolet (gm)", "gm"].includes(brand) && model === "onix" && year === 2023
    && (!fuel || ["flex", "gasolina", "etanol"].includes(fuel))) {
    const version = matchOnixEngine(engine);
    if (version) guide = version === "turbo" ? onixTurbo : onixAspirated;
    else if (!engine || engine === "1.0" || engine === "1.0 flex") prompt = "Informe se o Onix é 1.0 aspirado ou 1.0 turbo.";
  }

  if (resolve && (identity.motulGuideId || (!guide && !prompt))) {
    try {
      ({ guide, prompt } = await resolve(identity));
    } catch {
      return { status: "unavailable", message: "O catálogo da Motul está indisponível no momento.", url: MOTUL_GUIDE_URL };
    }
  }
  if (!guide) return prompt
    ? { status: "select", message: prompt, url: MOTUL_GUIDE_URL }
    : { status: "uncovered", message: "Selecione a versão do seu veículo no Guia Motul Brasil.", url: MOTUL_GUIDE_URL };
  const url = MOTUL_GUIDE_URL + "/recommendations/" + guide.id;
  try {
    const products = await readGuide(guide);
    if (products.length) return { status: "found", vehicle: guide.vehicle, products, url };
  } catch { /* The link still lets the user open the guide directly. */ }
  return { status: "unavailable", message: "A ficha da Motul está indisponível para consulta no app agora.", url };
}

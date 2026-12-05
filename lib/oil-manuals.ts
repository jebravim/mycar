import { createHash } from "node:crypto";
import { matchOnixEngine, normalizeVehicleText, type OilIdentity, type OilLookup, type OilManualSource } from "./oil-lookup.ts";

type Manual = OilManualSource & { sha256: string };
type Match = {
  manual: Manual;
  oil: { viscosity: string; spec: string; capacity: number };
  checkCap?: boolean;
};

const makerManuals: Record<string, OilManualSource> = {
  audi: { url: "https://ownersmanual.audi.com/home/", label: "Manual oficial Audi" },
  chevrolet: { url: "https://www.chevrolet.com.br/servicos/manuais", label: "Manuais Chevrolet" },
  fiat: { url: "https://servicos.fiat.com.br/manuais.html", label: "Manuais Fiat" },
};

function onixManual(year: number, file: string, page: number, sha256: string): Manual {
  return {
    url: "https://meu.chevrolet.com.br/content/dam/gmownercenter/gmsa/gmbr/dynamic/manuals/"
      + year + "/chevrolet/Onix/pt/" + file + "#page=" + page,
    label: "Manual Chevrolet — Onix/Onix Plus " + year,
    sha256,
  };
}

const dexos2 = "GM dexos1 Gen 2";
const onixManuals: Record<number, { manual: Manual; spec: string }> = {
  2021: { manual: onixManual(2021, "om_ng-chevrolet_Onix_my21-pt_BR.pdf", 284, "d305f1efe292f99e88b155d43115aa8e3f36c91b5327752c157762896812f364"), spec: dexos2 },
  2022: { manual: onixManual(2022, "om_ng-chevrolet_Onix%20Plus_my22-pt_BR%20II.pdf", 282, "670934ff92ecc78a377d1f8589b82744ce949a614485ac2505d9c85f215d564a"), spec: dexos2 },
  2023: { manual: onixManual(2023, "om_ng-chevrolet_Onix_my23-pt_BR.pdf", 282, "993d3cafab75f94ae50222e4cc2d436a2a246c588fb9a2d9ff04ee1c5b3afd86"), spec: "GM dexos1 Gen 3" },
  2024: { manual: onixManual(2024, "om_ng-chevrolet_Onix_my24-pt_BR.pdf", 282, "56cb8b898c541f8e8fca589fe9d5247f31e3a2277c97fee9e73f8cd175016206"), spec: "GM dexos1" },
  2025: { manual: onixManual(2025, "om_ng-chevrolet_Onix_my25-pt_BR.pdf", 288, "dddfebfa9cbb26cb377544edafc70ac8d6ae9d381996614db349d62f8c0ead83"), spec: "GM dexos1" },
};
const onix2019: Manual = {
  ...onixManual(2019, "om_ng-chevrolet_Onix_my19-pt_BR.pdf.pdf", 324, "f318fc96543a94f37115f87cdefcaa488fb4a64ac153e8247431260b407ff76f"),
  label: "Manual Chevrolet — Onix 2019",
};
const argo2018: Manual = {
  url: "https://servicos.fiat.com.br/content/dam/fiat/products/handbooks/358/2018/handbook-2018-argo.pdf#page=289",
  label: "Manual Fiat — Argo 2018",
  sha256: "bf770acde104211a1bab9e9c98a3771225c3b1bd1e60e4cfb599ca2590807023",
};
const audi2011: Manual = {
  url: "https://static.nhtsa.gov/odi/tsbs/2015/MC-10120887-9999.pdf#page=3",
  label: "Boletim Audi of America — A3 2011 (CCTA/CBFA)",
  sha256: "42a0e1609f652b6086363a8c366a14e14a7b38717d04aedc78fa5534213b099a",
};

function matchManual(brand: string, model: string, year: number, engine: string, fuel: string): Match | OilLookup {
  const source = Object.hasOwn(makerManuals, brand) ? makerManuals[brand] : undefined;
  const needsEngine = (message: string): OilLookup => ({ status: "needs-engine", message, source });
  const uncovered: OilLookup = {
    status: "uncovered", source,
    message: "A consulta ainda não tem uma ficha verificada para esse veículo. Confira o manual da versão.",
  };

  if (brand === "chevrolet" && /^(onix|onix plus)$/.test(model) && (!fuel || fuel === "flex" || fuel === "gasolina" || fuel === "etanol")) {
    if (year === 2019 && model === "onix") {
      if (!/^1\.[04](?: spe\/?4(?: eco)?)?(?: (?:aspirado|flex))*$/.test(engine)) {
        return needsEngine("Informe o motor como 1.0 SPE/4 ou 1.4 SPE/4, conforme o manual.");
      }
      return { manual: onix2019, oil: { viscosity: "0W-20", spec: "GM dexos1", capacity: 3.5 } };
    }
    const edition = onixManuals[year];
    if (!edition) return uncovered;
    const variant = matchOnixEngine(engine);
    if (!variant) {
      return needsEngine("Informe se o motor é 1.0 aspirado ou 1.0 turbo. As duas versões podem usar viscosidades diferentes.");
    }
    const turbo = variant === "turbo";
    return {
      manual: edition.manual,
      oil: { viscosity: turbo ? "5W-30" : "0W-20", spec: edition.spec, capacity: 3.75 },
      checkCap: turbo && year === 2025,
    };
  }

  if (brand === "fiat" && model === "argo" && year === 2018 && (!fuel || fuel === "flex" || fuel === "gasolina" || fuel === "etanol")) {
    const variant = /^(1\.[038])(?: (?:firefly|e[ .-]?torq))?(?: flex)?$/.exec(engine);
    if (!variant || (engine.includes("firefly") && variant[1] === "1.8") || (/torq/.test(engine) && variant[1] !== "1.8")) {
      return needsEngine("Informe a versão do motor do Argo, como 1.0 Firefly, 1.3 Firefly ou 1.8 E.torQ.");
    }
    const oil = {
      "1.0": { viscosity: "0W-20", spec: "Fiat 9.55535-GSX", capacity: 2.54 },
      "1.3": { viscosity: "0W-20", spec: "Fiat 9.55535-GSX", capacity: 3.36 },
      "1.8": { viscosity: "5W-30 FE", spec: "Fiat 9.55535-G1", capacity: 4.7 },
    }[variant[1]];
    return oil ? { manual: argo2018, oil } : uncovered;
  }

  if (brand === "audi" && /^(a3|a3 sportback)$/.test(model) && year === 2011 && (!fuel || fuel === "gasolina")) {
    if (/^(?:2\.0 tfsi )?(?:ccta|cbfa)$/.test(engine)) {
      return { manual: audi2011, oil: { viscosity: "5W-40 / 5W-30 / 0W-40", spec: "VW 502 00", capacity: 4.6 } };
    }
    if (!engine || /^2\.0(?: (?:t|turbo|tfsi)(?: gasolina)?)?$/.test(engine)) {
      return needsEngine("O A3 2011 teve várias motorizações. Informe o código do motor para conferir a ficha da sua versão.");
    }
  }

  return uncovered;
}

const maxPdfBytes = 24 * 1024 * 1024;

export async function verifyPublicManual(url: string, sha256: string) {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("application/pdf")
      || Number(response.headers.get("content-length")) > maxPdfBytes) {
    await response.body?.cancel();
    throw new Error("Manual indisponível");
  }

  const reader = response.body.getReader();
  const hash = createHash("sha256");
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxPdfBytes) {
      await reader.cancel();
      throw new Error("Manual excede o limite");
    }
    hash.update(value);
  }

  // Release a reviewed specification only for the exact edition it came from.
  return hash.digest("hex") === sha256;
}

export async function lookupOil(identity: OilIdentity, verifyManual = verifyPublicManual): Promise<OilLookup> {
  const inputBrand = normalizeVehicleText(identity.brand);
  const brand = inputBrand === "gm" ? "chevrolet" : inputBrand;
  const model = normalizeVehicleText(identity.model);
  const year = Number(identity.year);
  const engine = normalizeVehicleText(identity.engine);
  const fuel = normalizeVehicleText(identity.fuel);
  if (!brand || !model || !Number.isInteger(year) || year < 1900 || year > 2100) {
    return { status: "incomplete", message: "Salve a marca, o modelo e o ano-modelo para começar a consulta." };
  }

  const match = matchManual(brand, model, year, engine, fuel);
  if ("status" in match) return match;

  const { url, label, sha256 } = match.manual;
  const source = { url, label };
  try {
    if (!(await verifyManual(url.split("#")[0], sha256))) {
      return { status: "unavailable", message: "A edição do manual mudou. Abra o documento para conferir a especificação atual.", source };
    }
  } catch {
    return { status: "unavailable", message: "O manual não respondeu agora. Tente a consulta novamente ou abra a fonte.", source };
  }

  if (match.checkCap) {
    return {
      status: "check-cap", source,
      message: "O manual indica GM dexos1, mas orienta conferir na tampa do motor se o seu veículo usa SAE 5W-30 ou SAE 0W-20.",
    };
  }
  return { status: "found", ...match.oil, source };
}

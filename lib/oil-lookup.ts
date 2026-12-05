export type OilIdentity = {
  brand: string;
  model: string;
  year: string | number | null;
  engine: string;
  fuel: string;
  motulGuideId?: string | null;
};

export const MOTUL_GUIDE_URL = "https://www.motul.com/pt-BR/lubricants";

export type MotulProduct = { name: string; url: string };
export type MotulOilLookup =
  | { status: "found"; vehicle: string; products: MotulProduct[]; url: string }
  | { status: "select" | "uncovered" | "unavailable"; message: string; url: string };

export type OilLookupResponse =
  | { status: "incomplete"; message: string }
  | { status: "uncovered"; message: ""; motul: MotulOilLookup };

export type MotulCatalogOption = { id: string; name: string };
export type MotulBrand = MotulCatalogOption & { years: string[] };

export function isMotulCatalogId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,350}$/.test(value);
}

export function normalizeVehicleText(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
    .replace(/(\d),(\d)/g, "$1.$2").replace(/\s+/g, " ");
}

export function matchOnixEngine(engine: string) {
  if (/^1\.0(?:l)?(?: l3)?(?: flex)? turbo(?: flex)?$/.test(engine)) return "turbo";
  if (/^(?:1\.0(?:l)?(?: l3)?(?: flex)? (?:natural )?aspirado|1\.0(?:l)?(?: l3)? mpi)(?: flex)?$/.test(engine)) return "aspirated";
  return null;
}

export function oilLookupKey(vehicle: OilIdentity) {
  return new URLSearchParams({
    brand: normalizeVehicleText(vehicle.brand ?? ""),
    model: normalizeVehicleText(vehicle.model ?? ""),
    year: String(vehicle.year || ""),
    engine: normalizeVehicleText(vehicle.engine ?? ""),
    fuel: normalizeVehicleText(vehicle.fuel ?? ""),
    motulGuideId: vehicle.motulGuideId ?? "",
  }).toString();
}

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { requireUserId } from "@/lib/session";

export const runtime = "nodejs";

function isPrivateAddress(address: string) {
  if (address === "::1" || address === "0:0:0:0:0:0:0:1") return true;
  if (address.startsWith("10.") || address.startsWith("127.") || address.startsWith("169.254.") || address.startsWith("192.168.")) return true;
  const [first, second] = address.split(".").map(Number);
  if (first === 172 && second >= 16 && second <= 31) return true;
  const normalized = address.toLowerCase();
  return normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:") || normalized === "::";
}

async function assertPublicUrl(raw: string) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error("Link inválido");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new Error("Link não permitido");
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("Link não permitido");
  } else {
    const addresses = await lookup(host, { all: true });
    if (!addresses.length || addresses.some(item => isPrivateAddress(item.address))) throw new Error("Destino não permitido");
  }
  return url;
}

function meta(html: string, key: string) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["']${escaped}["']`, "i"),
  ];
  for (const pattern of patterns) { const match = html.match(pattern); if (match) return match[1]; }
  return "";
}

function productJson(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) { for (const item of value) { const found = productJson(item); if (found) return found; } return null; }
  const obj = value as Record<string, unknown>;
  const type = obj["@type"];
  if (type === "Product" || (Array.isArray(type) && type.includes("Product"))) return obj;
  for (const key of ["@graph", "mainEntity", "itemListElement"]) { const found = productJson(obj[key]); if (found) return found; }
  return null;
}

function priceFromOffers(offers: unknown) {
  const offer = Array.isArray(offers) ? offers[0] : offers;
  if (!offer || typeof offer !== "object") return 0;
  const obj = offer as Record<string, unknown>;
  const raw = obj.price ?? (obj.priceSpecification as Record<string, unknown> | undefined)?.price ?? obj.lowPrice;
  return Number(String(raw ?? "0").replace(/[^0-9.,]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".")) || 0;
}

function imageFromProduct(value: unknown) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return imageFromProduct(value[0]);
  if (value && typeof value === "object") return String((value as Record<string, unknown>).url || "");
  return "";
}

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (!userId) return Response.json({ error: "Não autorizado" }, { status: 401 });
  try {
    let current = await assertPublicUrl(String((await request.json()).url || ""));
    let response: Response | null = null;
    for (let redirects = 0; redirects < 4; redirects++) {
      response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(9000), headers: { "user-agent": "Mozilla/5.0 (compatible; MeuCarroEmDia/1.0)", accept: "text/html,application/xhtml+xml" } });
      if ([301,302,303,307,308].includes(response.status)) {
        const location = response.headers.get("location");
        if (!location) throw new Error("Redirecionamento inválido");
        current = await assertPublicUrl(new URL(location, current).toString());
        continue;
      }
      break;
    }
    if (!response?.ok) throw new Error(`A loja respondeu com status ${response?.status || 0}`);
    const length = Number(response.headers.get("content-length") || 0);
    if (length > 2_000_000) throw new Error("Página muito grande para consulta");
    const html = (await response.text()).slice(0, 1_500_000);
    let product: Record<string, unknown> | null = null;
    for (const match of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try { product = productJson(JSON.parse(match[1])); if (product) break; } catch {}
    }
    const title = String(product?.name || meta(html, "og:title") || html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "").trim();
    const directPrice = meta(html, "product:price:amount") || meta(html, "og:price:amount") || meta(html, "price");
    const price = priceFromOffers(product?.offers) || Number(directPrice.replace(/[^0-9.,]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".")) || 0;
    const image = imageFromProduct(product?.image) || meta(html, "og:image");
    return Response.json({ name: title.slice(0,160), price, image, store: current.hostname.replace(/^www\./, ""), found: Boolean(title || price) });
  } catch (error) {
    return Response.json({ found: false, error: error instanceof Error ? error.message : "Não foi possível consultar a loja" }, { status: 422 });
  }
}

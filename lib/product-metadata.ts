import { load } from "cheerio/slim";
import { parsePartPrice, type ProductPreview } from "./part-price.ts";

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | null => value != null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : value == null ? [] : [value];
const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const isBrl = (value: unknown) => /^(?:BRL|R\$)$/i.test(text(value));

function urlFrom(value: unknown, source: URL) {
  if (!text(value)) return null;
  try {
    const url = new URL(text(value), source);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function matchesPage(value: unknown, page: URL) {
  const url = urlFrom(value, page);
  if (!url || url.hostname !== page.hostname || url.pathname.replace(/\/$/, "") !== page.pathname.replace(/\/$/, "")) return false;
  for (const [key, expected] of url.searchParams) {
    if (page.searchParams.get(key) !== expected) return false;
  }
  return true;
}

function getProducts(value: unknown, output: RecordValue[], depth = 0) {
  if (depth > 10 || output.length >= 60) return;
  for (const candidate of list(value).slice(0, 100)) {
    const item = object(candidate);
    if (!item) continue;
    if (list(item["@type"]).some(type => /(?:^|\/)Product$/.test(text(type)))) output.push(item);
    for (const key of ["@graph", "mainEntity", "hasVariant"]) getProducts(item[key], output, depth + 1);
  }
}

function uniquePrice(prices: (number | null)[]) {
  const values = new Set(prices.filter((price): price is number => price !== null));
  return values.size === 1 ? [...values][0] : null;
}

function priceFromOffer(value: unknown, defaultCurrency: unknown): number | null {
  const offer = object(value);
  if (!offer || /(?:OutOfStock|Discontinued|SoldOut)$/i.test(text(offer.availability))) return null;
  const currency = offer.priceCurrency ?? defaultCurrency;
  if (currency && !isBrl(currency)) return null;
  const direct = isBrl(currency) || /^R\$/i.test(text(offer.price)) ? parsePartPrice(offer.price) : null;
  if (direct !== null) return direct;
  const low = parsePartPrice(offer.lowPrice);
  const high = parsePartPrice(offer.highPrice);
  if (low !== null && isBrl(currency) && (low === high || Number(offer.offerCount) === 1)) return low;

  return uniquePrice(list(offer.priceSpecification).map(value => {
    const specification = object(value);
    if (!specification || specification.billingDuration || specification.billingIncrement || specification.referenceQuantity
      || /(?:StrikethroughPrice|ListPrice|Installment|InvoicePrice)$/i.test(text(specification.priceType))) return null;
    return isBrl(specification.priceCurrency ?? currency) ? parsePartPrice(specification.price) : null;
  }));
}

function productImage(value: unknown, page: URL) {
  for (const entry of list(value)) {
    const url = urlFrom(object(entry)?.url ?? entry, page);
    if (url) return url.href;
  }
  return "";
}

function vtexVariant($: ReturnType<typeof load>, page: URL): { price: number | null; image: string } | null {
  const requestedSku = page.searchParams.get("idsku") ?? page.searchParams.get("skuId");
  if (requestedSku) {
    for (const script of $("script").toArray()) {
      const data = $(script).text().match(/\bskuJson_0\s*=\s*(\{[^\r\n]*\})\s*;/)?.[1];
      if (!data) continue;
      try {
        const variant = list(JSON.parse(data).skus).map(object).find(sku => sku && String(sku.sku) === requestedSku);
        if (variant) {
          return {
            price: variant.available === true && isBrl($('meta[name="currency"]').attr("content"))
              ? parsePartPrice(Number(variant.bestPrice) / 100) : null,
            image: productImage(variant.image, page),
          };
        }
      } catch { /* A malformed store script is not a price source. */ }
    }
    return null;
  }
  const price = $("strong.skuBestPrice, .valor-por .skuBestPrice").first().text().trim();
  return price ? {
    price: /^R\$/i.test(price) && !$(".plugin-preco").first().hasClass("unavailable") ? parsePartPrice(price) : null,
    image: productImage($("#image-main").first().attr("src"), page),
  } : null;
}

export function parseProductMetadata(html: string, page: URL): ProductPreview {
  const $ = load(html);
  const meta = (...keys: string[]) => {
    for (const key of keys) {
      const value = $("head meta").filter((_, element) =>
        ["property", "name", "itemprop"].some(attribute => $(element).attr(attribute) === key)).first().attr("content");
      if (value) return value.trim();
    }
    return "";
  };
  const products: RecordValue[] = [];
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try { getProducts(JSON.parse($(script).text()), products); } catch { /* Skip invalid JSON-LD. */ }
  }
  const matchingProducts = products.filter(product =>
    [product.url, product["@id"], object(product.mainEntityOfPage)?.["@id"]].some(url => matchesPage(url, page)));
  const product = matchingProducts.length === 1 ? matchingProducts[0] : products.length === 1 ? products[0] : null;
  const offerCandidates = list(product?.offers);
  const matchingOffers = offerCandidates.filter(offer => matchesPage(object(offer)?.url, page));
  const currency = meta("product:price:currency", "og:price:currency", "priceCurrency", "currency");
  const structured = uniquePrice((matchingOffers.length ? matchingOffers : offerCandidates).map(offer => priceFromOffer(offer, currency)));
  const amount = meta("product:price:amount", "og:price:amount", "price");
  const openGraph = isBrl(currency) || /^R\$/i.test(amount) ? parsePartPrice(amount) : null;
  const microdata = uniquePrice($('[itemprop="offers"]').toArray().map(offer => {
    const scope = $(offer);
    if (/OutOfStock|Discontinued|SoldOut/i.test(scope.find('[itemprop="availability"]').first().attr("href") ?? "")) return null;
    const currencyNode = scope.find('[itemprop="priceCurrency"]').first();
    const priceNode = scope.find('[itemprop="price"]').first();
    const raw = priceNode.attr("content") ?? priceNode.attr("value") ?? priceNode.text();
    return isBrl(currencyNode.attr("content") ?? currencyNode.text()) || /^R\$/i.test(raw.trim()) ? parsePartPrice(raw) : null;
  }));
  const store = page.hostname.replace(/^www\./, "");
  const isSpaTurbo = store === "spaturbo.com.br" && /\/p\/?$/.test(page.pathname);
  const vtex = isSpaTurbo ? vtexVariant($, page) : null;
  const explicitVariant = isSpaTurbo && (page.searchParams.has("idsku") || page.searchParams.has("skuId"));
  const price = explicitVariant ? vtex?.price ?? null : vtex?.price ?? structured ?? openGraph ?? microdata;
  const name = (text(product?.name) || meta("og:title") || (isSpaTurbo ? $(".productName").first().text() : "") || $("title").first().text())
    .trim().slice(0, 160);
  return {
    price,
    name,
    image: (vtex?.image || productImage(product?.image, page) || productImage(meta("og:image"), page)).slice(0, 2_000),
    store,
    status: price === null ? "missing" : "found",
  };
}

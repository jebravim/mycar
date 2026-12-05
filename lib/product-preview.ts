import { lookup } from "node:dns/promises";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import ipaddr from "ipaddr.js";
import { parseProductMetadata } from "./product-metadata.ts";
import type { ProductPreview } from "./part-price.ts";

const maxHtmlBytes = 3 * 1024 * 1024;

export function productUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2_000) throw new Error("Informe um link de produto válido.");
  const url = URL.parse(value.trim());
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port
    || !url.hostname.includes(".") || isIP(url.hostname) || /\.(?:localhost|local|internal)\.?$/i.test(url.hostname)) {
    throw new Error("Informe um link público de uma loja.");
  }
  return url;
}

async function requestPage(url: URL, signal: AbortSignal) {
  const addresses = await lookup(url.hostname, { all: true });
  signal.throwIfAborted();
  if (!addresses.length || addresses.some(({ address }) => ipaddr.process(address).range() !== "unicast")) {
    throw new Error("O destino informado não é público.");
  }
  // The connection uses the same address that was checked, including after redirects.
  const address = addresses.find(item => item.family === 4) ?? addresses[0];
  const request = url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise<IncomingMessage>((resolve, reject) => {
    const operation = request(url, {
      signal, agent: false, family: address.family,
      lookup: (_hostname, options, callback) => options.all
        ? callback(null, [address])
        : callback(null, address.address, address.family),
      headers: {
        accept: "text/html,application/xhtml+xml",
        "accept-language": "pt-BR,pt;q=0.9",
        "accept-encoding": "identity",
        "user-agent": "Mozilla/5.0 (compatible; MyCar/2.0)",
      },
    }, resolve);
    operation.once("error", reject);
    operation.end();
  });
}

async function readHtml(response: IncomingMessage) {
  if (!/text\/html|application\/xhtml\+xml/i.test(response.headers["content-type"] ?? "")
    || Number(response.headers["content-length"] ?? 0) > maxHtmlBytes) {
    response.destroy();
    throw new Error("A loja não retornou uma página de produto compatível.");
  }
  const encoding = response.headers["content-encoding"]?.toLowerCase();
  const decoder = encoding === "gzip" ? createGunzip()
    : encoding === "br" ? createBrotliDecompress()
    : encoding === "deflate" ? createInflate() : null;
  if (decoder) response.once("error", error => decoder.destroy(error));
  const stream = decoder ? response.pipe(decoder) : response;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > maxHtmlBytes) throw new Error("A página da loja é grande demais para consultar.");
      chunks.push(chunk);
    }
  } finally {
    response.destroy();
  }
  const charset = /charset\s*=\s*(?:["'])?([\w-]+)/i.exec(response.headers["content-type"] ?? "")?.[1];
  return new TextDecoder(charset || "utf-8").decode(Buffer.concat(chunks, size));
}

export async function fetchProductPreview(raw: unknown): Promise<ProductPreview> {
  let url = productUrl(raw);
  const signal = AbortSignal.timeout(11_000);
  for (let redirects = 0; redirects <= 5; redirects++) {
    const store = url.hostname.replace(/^www\./, "");
    const market = store === "mercadolivre.com.br" || store.endsWith(".mercadolivre.com.br");
    const blocked = { name: "", image: "", price: null, store, status: "blocked" } as const;
    if (market && /^\/(?:gz\/account-verification|security\/|login)(?:\/|$)/i.test(url.pathname)) return blocked;
    const response = await requestPage(url, signal);
    const status = response.statusCode ?? 0;
    if ([301, 302, 303, 307, 308].includes(status)) {
      const location = response.headers.location;
      response.destroy();
      if (!location) throw new Error("O link da loja está incompleto.");
      url = productUrl(new URL(location, url).href);
      continue;
    }
    if ([401, 403, 429].includes(status)) {
      response.destroy();
      return blocked;
    }
    if (status < 200 || status >= 300) {
      response.destroy();
      throw new Error("Não consegui abrir a página da loja agora.");
    }
    return parseProductMetadata(await readHtml(response), url);
  }
  throw new Error("O link fez redirecionamentos demais.");
}

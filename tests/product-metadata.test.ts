import assert from "node:assert/strict";
import test from "node:test";
import { parsePartPrice } from "../lib/part-price.ts";
import { parseProductMetadata } from "../lib/product-metadata.ts";

test("lê o preço atual da SPA Turbo sem confundir o valor anterior ou a parcela", () => {
  const result = parseProductMetadata(
    '<strong class="skuListPrice">R$ 3.310,70</strong><em class="valor-por"><strong class="skuBestPrice">R$ 2.878,88</strong></em><strong class="skuBestInstallmentValue">R$ 479,81</strong>',
    new URL("https://www.spaturbo.com.br/coletor/p"),
  );
  assert.equal(result.price, 2878.88);
});

test("seleciona o SKU que está no link e não usa outro quando o SKU não existe", () => {
  const html = '<meta name="currency" content="R$"><strong class="skuBestPrice">R$ 2.878,88</strong>'
    + '<script>var skuJson_0 = {"skus":[{"sku":4269,"available":true,"bestPrice":297815}]};</script>';
  assert.equal(parseProductMetadata(html, new URL("https://www.spaturbo.com.br/coletor/p?idsku=4269")).price, 2978.15);
  assert.equal(parseProductMetadata(html, new URL("https://www.spaturbo.com.br/coletor/p?idsku=4444")).price, null);
});

test("lê ofertas estruturadas em reais sem tomar outra moeda ou valor riscado por preço atual", () => {
  const page = new URL("https://www.example.com/peca");
  const markup = {
    "@type": "Product", name: "Coletor de admissão", offers: {
      priceCurrency: "BRL",
      priceSpecification: [{ price: 400, priceType: "https://schema.org/StrikethroughPrice" }, { price: 379.9 }],
    },
  };
  const script = () => '<script type="application/ld+json">' + JSON.stringify(markup) + "</script>";
  assert.equal(parseProductMetadata(script(), page).price, 379.9);
  markup.offers.priceCurrency = "USD";
  assert.equal(parseProductMetadata(script(), page).price, null);
});

test("mantém centavos e separador de milhar em preços manuais", () => {
  assert.equal(parsePartPrice("R$ 2.878,88"), 2878.88);
  assert.equal(parsePartPrice("2890.5"), 2890.5);
  assert.equal(parsePartPrice("6x de R$ 479,81"), null);
});
test("aceita custo zero quando registrado sem confundir um campo vazio com preço", () => {
  assert.equal(parsePartPrice("0,00", { allowZero: true }), 0);
  assert.equal(parsePartPrice("", { allowZero: true }), null);
  assert.equal(parsePartPrice("-1,00", { allowZero: true }), null);
  assert.equal(parsePartPrice("0,00"), null);
});

import assert from "node:assert/strict";
import test from "node:test";
import { lookupMotulOil, parseMotulProducts } from "../lib/motul-oil.ts";

const guide = { model: "A3", year: 2011, version: "2.0 TFSI" };
const audi = { brand: "Audi", model: "A3", year: 2011, engine: "2.0 TFSI", fuel: "Gasolina" };
const html = `<main>
  <div><span>Modelo</span><span>A3 (2011)</span></div>
  <div><span>Tipo</span><span>2.0 TFSI</span></div>
  <h3><button aria-controls="engine">motor</button></h3>
  <div id="engine" role="region">
    <a href="/pt-BR/products/17720">MOTUL 8100 X-Clean+ 5W-30</a>
    <a href="/pt-BR/products/17720?sku=106376">MOTUL 8100 X-Clean+ 5W-30</a>
  </div>
  <h3><button aria-controls="transmission">transmissão</button></h3>
  <div id="transmission" role="region"><a href="/pt-BR/products/999">MOTUL MULTI DCTF</a></div>
</main>`;

test("extrai somente os produtos do motor e reúne links repetidos para a mesma ficha", () => {
  assert.deepEqual(parseMotulProducts(html, guide), [
    { name: "MOTUL 8100 X-Clean+ 5W-30", url: "https://www.motul.com/pt-BR/products/17720" },
  ]);
  assert.deepEqual(parseMotulProducts(html, { ...guide, version: "1.6" }), []);
  assert.deepEqual(parseMotulProducts(html, { ...guide, year: 2012 }), []);
});

test("exige motor e ano compatíveis para consultar a ficha brasileira", async () => {
  const result = await lookupMotulOil(audi, async entry => parseMotulProducts(html, entry));
  assert.equal(result?.status, "found");
  const shouldNotFetch = async () => assert.fail("Não deve consultar ficha de outra versão");
  assert.equal((await lookupMotulOil({ ...audi, engine: "2.0" }, shouldNotFetch))?.status, "select");
  assert.equal((await lookupMotulOil({ ...audi, year: 2012 }, shouldNotFetch))?.status, "uncovered");
  assert.equal((await lookupMotulOil({ ...audi, fuel: "Diesel" }, shouldNotFetch))?.status, "uncovered");
});

test("mantém o link da Motul quando a consulta do motor falha", async () => {
  const result = await lookupMotulOil(audi, async () => { throw new Error("Guia indisponível"); });
  assert.equal(result?.status, "unavailable");
  assert.match(result?.url ?? "", /^https:\/\/www\.motul\.com\/pt-BR\/lubricants\/recommendations\//);
  assert.equal(await lookupMotulOil({ ...audi, year: null }), undefined);
});

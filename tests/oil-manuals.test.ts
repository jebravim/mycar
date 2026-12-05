import assert from "node:assert/strict";
import test from "node:test";
import { lookupOil } from "../lib/oil-manuals.ts";

const onix = { brand: "Chevrolet", model: "Onix", year: 2023, engine: "1.0 turbo", fuel: "Flex" };
const verified = async () => true;
const shouldNotFetch = async () => assert.fail("Uma edição sem correspondência não deve ser consultada");

test("distingue a viscosidade dos motores aspirado e turbo do mesmo Onix", async () => {
  const turbo = await lookupOil(onix, verified);
  const aspirated = await lookupOil({ ...onix, engine: "1,0 aspirado" }, verified);
  assert.equal(turbo.status, "found");
  assert.equal(aspirated.status, "found");
  assert.equal(turbo.viscosity, "5W-30");
  assert.equal(aspirated.viscosity, "0W-20");
  assert.equal(turbo.capacity, 3.75);
});

test("pede a motorização em vez de escolher um óleo para um carro ambíguo", async () => {
  assert.equal((await lookupOil({ ...onix, engine: "1.0" }, shouldNotFetch)).status, "needs-engine");
  assert.equal((await lookupOil({
    brand: "Audi", model: "A3", year: 2011, engine: "2.0 TFSI", fuel: "Gasolina",
  }, shouldNotFetch)).status, "needs-engine");
});

test("orienta a conferir a tampa quando o manual lista duas viscosidades", async () => {
  const result = await lookupOil({ ...onix, year: 2025 }, verified);
  assert.equal(result.status, "check-cap");
  assert.match(result.message, /5W-30 ou SAE 0W-20/);
});

test("não reutiliza uma especificação quando o manual mudou ou o ano não está coberto", async () => {
  assert.equal((await lookupOil(onix, async () => false)).status, "unavailable");
  assert.equal((await lookupOil({ ...onix, year: 2014 }, shouldNotFetch)).status, "uncovered");
});

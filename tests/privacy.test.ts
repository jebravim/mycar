import assert from "node:assert/strict";
import { test } from "node:test";
import { legalDestination, noticeVersion, termsVersion, validLegalAcceptance } from "../lib/privacy.ts";

test("exige o aceite da versao atual dos termos e a confirmacao separada do aviso", () => {
  const receipt = { terms: termsVersion, notice: noticeVersion, adult: true };
  assert.equal(validLegalAcceptance(receipt), true);
  assert.equal(validLegalAcceptance({ ...receipt, notice: null }), false);
  assert.equal(validLegalAcceptance({ ...receipt, terms: "versao-antiga" }), false);
  assert.equal(validLegalAcceptance({ ...receipt, adult: "true" }), false);
  assert.equal(validLegalAcceptance({ signup: true }), false);
});

test("preserva somente rotas internas permitidas depois do aceite", () => {
  assert.equal(legalDestination("/gestao"), "/gestao");
  assert.equal(legalDestination("/privacidade/pedidos"), "/privacidade/pedidos");
  assert.equal(legalDestination("/dashboard?view=garagem"), "/dashboard?view=garagem");
  assert.equal(legalDestination("//outro.example"), "/dashboard");
  assert.equal(legalDestination("https://outro.example"), "/dashboard");
  assert.equal(legalDestination("/dashboard/../../login"), "/dashboard");
});

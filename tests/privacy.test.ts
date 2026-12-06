import assert from "node:assert/strict";
import { test } from "node:test";
import { legalAcceptanceFields, legalDestination, legalVersions, validLegalAcceptance } from "../lib/privacy.ts";

test("exige confirmar a leitura separadamente e aceitar a versão atual", () => {
  const versions = legalVersions(false);
  const form = new FormData();
  form.set("terms", "on");
  form.set("notice", "on");
  assert.equal(validLegalAcceptance(legalAcceptanceFields(form, versions), versions), false);
  form.set("terms-read", "yes");
  assert.equal(validLegalAcceptance(legalAcceptanceFields(form, versions), versions), false);
  form.set("notice-read", "yes");
  const receipt = legalAcceptanceFields(form, versions);
  assert.equal(validLegalAcceptance(receipt, versions), true);
  assert.equal(validLegalAcceptance({ ...receipt, notice: null }, versions), false);
  assert.equal(validLegalAcceptance({ ...receipt, adult: "true" }, versions), false);
  assert.equal(validLegalAcceptance({ signup: true }, versions), false);
});

test("o aceite beta não libera a versão pública", () => {
  const beta = legalVersions(false);
  const published = legalVersions(true);
  const receipt = { ...beta, adult: true, termsRead: true, noticeRead: true };
  assert.equal(validLegalAcceptance(receipt, beta), true);
  assert.equal(validLegalAcceptance(receipt, published), false);
});

test("preserva somente rotas internas permitidas depois do aceite", () => {
  assert.equal(legalDestination("/gestao"), "/gestao");
  assert.equal(legalDestination("/privacidade/pedidos"), "/privacidade/pedidos");
  assert.equal(legalDestination("/dashboard?view=garagem"), "/dashboard?view=garagem");
  assert.equal(legalDestination("//outro.example"), "/dashboard");
  assert.equal(legalDestination("https://outro.example"), "/dashboard");
  assert.equal(legalDestination("/dashboard/../../login"), "/dashboard");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { identityCategoryLabel, parseIdentityDetails } from "../lib/community-identities.ts";

test("aceita apresentação e link público opcional de perfil profissional", () => {
  const profile = parseIdentityDetails({
    name: "  Ana   Silva ", category: "mechanics", bio: "Revisão de veículos.", city: "Campinas",
    contactUrl: "https://example.invalid/agenda",
  }, "professional");
  assert.deepEqual(profile, {
    name: "Ana Silva", category: "mechanics", bio: "Revisão de veículos.", city: "Campinas",
    contactUrl: "https://example.invalid/agenda",
  });
  assert.equal(identityCategoryLabel("professional", "mechanics"), "Mecânica");
  assert.equal(identityCategoryLabel("page", "mechanics"), "");
});

test("o perfil pessoal descarta categoria e contato profissional ao voltar de modo", () => {
  const personal = parseIdentityDetails({
    name: "Ana Silva", category: "parts", contactUrl: "https://example.invalid/agenda",
  }, "personal");
  assert.equal(personal?.name, "Ana Silva");
  assert.equal(personal?.category, null);
  assert.equal(personal?.contactUrl, null);
});

test("preserva páginas antigas e recusa categorias inválidas e links com credenciais", () => {
  assert.equal(parseIdentityDetails({ name: "Oficina Silva" }, "page")?.category, null);
  assert.equal(parseIdentityDetails({ name: "Loja", category: "mechanics" }, "page"), null);
  assert.equal(parseIdentityDetails({ name: "Loja", contactUrl: "https://user:pass@example.invalid" }, "page"), null);
  assert.equal(parseIdentityDetails({ name: "dona@example.invalid" }, "personal"), null);
});

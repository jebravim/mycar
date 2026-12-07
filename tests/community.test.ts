import assert from "node:assert/strict";
import test from "node:test";
import { communityDiscussionUrl, communityInterests, communityLink, communityQuestionSearch, communitySearchWords, communityVehicle, isCommunityTopic } from "../lib/community.ts";
import { legalDestination } from "../lib/privacy.ts";
import { inferCommunityQuestionTopic } from "../lib/community-question-topic.ts";

test("o vínculo do veículo usa somente a identificação do modelo", () => {
  const vehicle = { brand: "Audi", model: "A3", year: 2011, engine: "2.0 TFSI", plate: "ABC1D23", mileage: 127500 };
  assert.equal(communityVehicle(vehicle), "Audi A3 · 2011 · 2.0 TFSI");
  assert.equal(communityVehicle({}), null);
});

test("o feed aceita assuntos conhecidos e links da web sem credenciais", () => {
  assert.equal(isCommunityTopic("projetos"), true);
  assert.equal(isCommunityTopic("fora-do-feed"), false);
  assert.equal(communityLink("https://example.org/peca"), "https://example.org/peca");
  assert.equal(communityLink("https://user:senha@example.org"), null);
  assert.equal(communityLink("javascript:alert(1)"), null);
});

test("a busca ignora acentos e o aviso mantém o destino da conversa", () => {
  assert.deepEqual(communitySearchWords("  AUDI   Óleo  5W-40 "), ["audi", "oleo", "5w-40"]);
  assert.equal(communityDiscussionUrl({ postId: "publication", commentId: "reply" }),
    "/dashboard?view=comunidade&post=publication&comment=reply");
});

test("o link compartilhado pode passar pelo login e pelo aceite até a publicação", () => {
  const postId = "abe70012-aa80-4bdc-ae98-5fbfd3923456";
  const link = new URL(communityDiscussionUrl({ postId }, "login"), "https://mycar.example");
  assert.equal(link.pathname, "/");
  assert.equal(link.searchParams.get("view"), "comunidade");
  assert.equal(link.searchParams.get("post"), postId);
  assert.equal(legalDestination(communityDiscussionUrl({ postId })), `/dashboard?view=comunidade&post=${postId}`);
});

test("as preferências aceitam apenas assuntos conhecidos sem duplicatas", () => {
  assert.deepEqual(communityInterests(["projetos", "lixo", "pecas", "projetos"]), ["pecas", "projetos"]);
  assert.deepEqual(communityInterests("projetos"), []);
});

test("a busca por dúvidas resolvidas usa termos distintos e preserva o ano do carro", () => {
  assert.deepEqual(communityQuestionSearch("Qual pastilha serve para o Civic 2018? Pastilha e disco."),
    ["pastilha", "serve", "civic", "2018", "disco"]);
  assert.deepEqual(communityQuestionSearch("Como eu faço? Vocês podem ajudar?"), []);
});

test("identifica o assunto da dúvida pelo texto e usa o padrão quando há empate", () => {
  assert.equal(inferCommunityQuestionTopic("Onde compro um filtro de óleo compatível com o Audi A3?"), "pecas");
  assert.equal(inferCommunityQuestionTopic("O que causa barulho depois da troca das pastilhas?"), "manutencao");
  assert.equal(inferCommunityQuestionTopic("Qual óleo devo usar no motor?"), "manutencao");
  assert.equal(inferCommunityQuestionTopic("O que preciso para rebaixar o carro?"), "projetos");
  assert.equal(inferCommunityQuestionTopic("Como foi a experiência de vocês comprando um usado?"), "experiencias");
  assert.equal(inferCommunityQuestionTopic("Qual a opinião sobre o filtro?"), null);
  assert.equal(inferCommunityQuestionTopic("Alguém pode me ajudar?"), null);
});

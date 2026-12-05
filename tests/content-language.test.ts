import assert from "node:assert/strict";
import test from "node:test";
import { hasInsults, insultError, visiblePublicText } from "../lib/content-language.ts";

test("rejeita xingamentos explícitos e disfarçados sem expor o termo na mensagem", async () => {
  for (const value of ["Você é um otário!", "MÉRDA.", "p0rr4", "i.d.i.o.t.a", "f d p", "b\u200bosta", "m*rda", "pooorrrraaa", "V4i tomar no cu"]) {
    assert.equal(hasInsults(value), true, value);
  }
  const response = insultError({ "seu comentário": "Você é um otário" });
  assert.equal(response?.status, 422);
  assert.deepEqual(await response?.json(), { error: "Revise seu comentário para retirar os xingamentos." });
});

test("preserva termos de manutenção e oculta somente textos públicos incompatíveis com a regra", () => {
  for (const value of ["computador de bordo", "Qual burro de partida vocês recomendam?", "A ignição está com o ponto retardado.",
    "Meu carro foi arrombado ontem.", "O burro do freio precisa de revisão", "Comprovante_pastilha-2026.pdf", "Qual filtro de óleo serve?"]) {
    assert.equal(hasInsults(value), false, value);
  }
  assert.equal(insultError({ "a observação": "Trocar a pastilha" }), null);
  assert.equal(visiblePublicText("Esse motor ficou caro", "Ocultado"), "Esse motor ficou caro");
  assert.equal(visiblePublicText("Esse motor ficou uma merda", "Ocultado"), "Ocultado");
});

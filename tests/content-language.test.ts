import assert from "node:assert/strict";
import test from "node:test";
import { hasInsults, insultError, visiblePublicText } from "../lib/content-language.ts";

test("rejeita termos pesados e grafias disfarçadas sem expor o termo na mensagem", async () => {
  for (const value of ["Vai se foder!", "CARALHO.", "p0rr4", "c.a.r.a.l.h.o", "f d p", "p\u200borra", "c*ralho",
    "pooorrrraaa", "V4i tomar no cu", "Foda se", "f*da-se", "Seu retardado"]) {
    assert.equal(hasInsults(value), true, value);
  }
  const response = insultError({ "seu comentário": "Vai se foder" });
  assert.equal(response?.status, 422);
  assert.deepEqual(await response?.json(), { error: "Revise seu comentário para retirar os xingamentos." });
});

test("aceita termos leves, usos de manutenção e relatos sobre danos no veículo", () => {
  for (const value of ["computador de bordo", "Qual burro de partida vocês recomendam?", "A ignição está com o ponto retardado.",
    "Meu carro foi arrombado ontem.", "O burro do freio precisa de revisão", "Comprovante_pastilha-2026.pdf", "Qual filtro de óleo serve?",
    "Você foi burro nessa conta.", "Que ideia idiota.", "i.d.i.o.t.a", "Não seja babaca, otário ou trouxa.",
    "O trânsito estava uma merda.", "Esse projeto ficou foda."]) {
    assert.equal(hasInsults(value), false, value);
  }
  assert.equal(insultError({ "a observação": "Trocar a pastilha" }), null);
  assert.equal(visiblePublicText("Esse motor ficou caro", "Ocultado"), "Esse motor ficou caro");
  assert.equal(visiblePublicText("Foi uma ideia idiota", "Ocultado"), "Foi uma ideia idiota");
  assert.equal(visiblePublicText("Um barulho do caralho", "Ocultado"), "Ocultado");
});

import assert from "node:assert/strict";
import test from "node:test";
import { parseGarageVisibility, privateGarage } from "../lib/garage-visibility.ts";

const part = "efaf1472-b735-4923-a301-2d964bf16ff1";

test("a configuração inicial da garagem é privada e sem itens selecionados", () => {
  assert.deepEqual(privateGarage, { enabled: false, showVehicle: false, showPhoto: false, partIds: [] });
  assert.equal(parseGarageVisibility({ enabled: true }), null);
  assert.equal(parseGarageVisibility({ ...privateGarage, enabled: "true", partIds: [part] }), null);
  assert.equal(parseGarageVisibility({ ...privateGarage, partIds: ["não é um ID"] }), null);
});

test("a foto exige que o carro esteja selecionado e cada peça entra uma vez", () => {
  assert.deepEqual(parseGarageVisibility({ enabled: true, showVehicle: false, showPhoto: true, partIds: [part, part.toUpperCase()] }),
    { enabled: true, showVehicle: false, showPhoto: false, partIds: [part] });
  assert.equal(parseGarageVisibility({ ...privateGarage, enabled: true, showVehicle: true, showPhoto: true })?.showPhoto, true);
});

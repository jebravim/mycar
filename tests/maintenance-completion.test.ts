import assert from "node:assert/strict";
import test from "node:test";
import { isEngineOilService, maintenanceDate, parseMaintenanceCompletion } from "../lib/maintenance-completion.ts";

test("registra serviços gratuitos e quilometragem zero na data local", () => {
  assert.equal(maintenanceDate(new Date("2026-12-05T01:00:00Z")), "2026-12-04");
  const input = { completedDate: "2026-12-04", completedMileage: 0, paidCost: 0, isOilChange: true };
  assert.deepEqual(parseMaintenanceCompletion(input, "2026-12-04"), input);
  assert.equal(parseMaintenanceCompletion({ ...input, completedDate: "2026-12-05" }, "2026-12-04"), null);
  assert.equal(parseMaintenanceCompletion({ ...input, completedDate: "2026-11-31" }, "2026-12-04"), null);
  assert.equal(parseMaintenanceCompletion({ ...input, completedMileage: -1 }, "2026-12-04"), null);
});

test("identifica troca de óleo do motor sem confundir com transmissão", () => {
  assert.equal(isEngineOilService("Troca de óleo e filtro"), true);
  assert.equal(isEngineOilService("Troca de óleo do câmbio"), false);
  assert.equal(isEngineOilService("Troca de pastilhas"), false);
});

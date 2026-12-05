import assert from "node:assert/strict";
import test from "node:test";
import { addMonths, getOilRecommendation } from "../lib/oil.ts";

const baseVehicle = {
  mileage: 49_600,
  engine: "2.0 flex",
  fuel: "Flex",
  oilViscosity: "5W-30",
  oilSpec: "API SP",
  oilCapacity: 4.2,
  oilChangeKm: 10_000,
  oilChangeMonths: 12,
  lastOilChangeDate: "2026-01-10",
  lastOilChangeMileage: 40_000,
  notificationDaysBefore: 7,
};

test("preserva o último dia válido ao somar meses", () => {
  assert.equal(addMonths("2025-01-31", 1), "2025-02-28");
});

test("avisa quando faltam até 500 km para a troca", () => {
  const result = getOilRecommendation(baseVehicle, new Date("2026-01-01T12:00:00"));
  assert.equal(result.due, "soon");
  assert.equal(result.kmRemaining, 400);
  assert.equal(result.complete, true);
});

test("marca a troca como vencida pela quilometragem", () => {
  const result = getOilRecommendation({...baseVehicle,mileage:50_100},new Date("2026-01-01T12:00:00"));
  assert.equal(result.due, "overdue");
});

test("não inventa recomendação quando faltam dados do manual", () => {
  const result = getOilRecommendation({...baseVehicle,oilSpec:"",oilCapacity:""},new Date("2026-01-01T12:00:00"));
  assert.equal(result.complete, false);
  assert.deepEqual(result.missing,["norma do óleo","capacidade com filtro"]);
});

test("distingue quilometragem em branco de zero ao calcular a troca", () => {
  const now = new Date("2026-02-01T12:00:00");
  const dateOnly = getOilRecommendation({ ...baseVehicle, lastOilChangeMileage: null }, now);
  assert.equal(dateOnly.dueDate, "2027-01-10");
  assert.equal(dateOnly.dueMileage, null);
  assert.equal(dateOnly.due, "ok");
  const withZero = getOilRecommendation({ ...baseVehicle, lastOilChangeMileage: 0 }, now);
  assert.equal(withZero.dueMileage, 10_000);
});

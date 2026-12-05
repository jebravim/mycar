import assert from "node:assert/strict";
import test from "node:test";
import { summarizeServiceCosts } from "../lib/maintenance-details.ts";

test("separa valores pagos por data de conclusão e estimativas pendentes", () => {
  const services = [
    { done: true, completedDate: "2026-12-03", paidCost: 123.45, cost: 150 },
    { done: true, completedDate: "2026-11-30", paidCost: 200.01, cost: 300 },
    { done: true, completedDate: "2026-12-02", paidCost: null, cost: 99 },
    { done: false, completedDate: null, cost: 78.10 },
    { done: false, cost: 0 },
  ];
  assert.deepEqual(summarizeServiceCosts(services, "2026-12"), { month: 12_345, paid: 32_346, estimated: 7_810 });
});

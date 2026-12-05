import assert from "node:assert/strict";
import test from "node:test";
import { summarizeParts } from "../lib/part-inventory.ts";

test("soma quantidades e preços pelo estado da peça e mantém o total em centavos", () => {
  const first = { owned: true, price: 499.99 };
  const second = { owned: false, price: 0.31 };
  const legacy = { price: 0 };
  assert.deepEqual(summarizeParts([first, second, legacy]), {
    all: { count: 3, cents: 50030 },
    owned: { count: 1, cents: 49999 },
    wanted: { count: 2, cents: 31 },
  });
  assert.deepEqual(summarizeParts([{ ...first, owned: false }, second, legacy]).owned, { count: 0, cents: 0 });
});

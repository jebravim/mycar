import assert from "node:assert/strict";
import { test } from "node:test";
import { initialReportFilters, isReportCategory, parseReportFilters } from "../lib/moderation-reports.ts";

test("abre a fila de denúncias pendentes e combina filtros com busca e ordenação", () => {
  assert.deepEqual(parseReportFilters(new URLSearchParams()), initialReportFilters);
  assert.deepEqual(parseReportFilters(new URLSearchParams({
    status: "resolved", target: "comment", category: "fraud", from: "2026-12-05", to: "2026-12-06",
    visibility: "hidden", search: "  golpe  ", sort: "oldest",
  })), {
    status: "resolved", target: "comment", category: "fraud", from: "2026-12-05", to: "2026-12-06",
    visibility: "hidden", search: "golpe", sort: "oldest",
  });
});

test("permite consultar denúncias antigas sem inventar categorias", () => {
  assert.equal(parseReportFilters(new URLSearchParams("category=uncategorized"))?.category, "uncategorized");
  assert.equal(isReportCategory("uncategorized"), false);
  assert.equal(isReportCategory("privacy"), true);
  assert.equal(isReportCategory("constructor"), false);
});

test("rejeita datas inválidas, intervalos invertidos e filtros desconhecidos", () => {
  for (const value of ["from=2026-02-29", "to=2026-13-15", "from=2026-12-07&to=2026-12-06",
    "status=closed", "target=user", "category=unknown", "visibility=private", "sort=sideways", "search=%00"]) {
    assert.equal(parseReportFilters(new URLSearchParams(value)), null);
  }
  assert.equal(parseReportFilters(new URLSearchParams("from=2028-02-29&to=2028-02-29"))?.to, "2028-02-29");
});

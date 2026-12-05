const brasilDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});

export function maintenanceDate(now = new Date()) {
  return brasilDate.format(now);
}

export function isEngineOilService(title: string) {
  const text = title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return /\btroca\b.*\boleo\b/.test(text) && !/\b(cambio|transmissao|diferencial|direcao)\b/.test(text);
}

export function parseMaintenanceCompletion(input: Record<string, unknown>, today = maintenanceDate()) {
  const { completedDate, completedMileage, paidCost, isOilChange } = input;
  if (typeof completedDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(completedDate)
    || completedDate < "1900-01-01" || completedDate > today) return null;
  const date = new Date(completedDate + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== completedDate) return null;
  if (typeof completedMileage !== "number" || !Number.isInteger(completedMileage)
    || completedMileage < 0 || completedMileage > 2_147_483_647) return null;
  if (typeof paidCost !== "number" || !Number.isFinite(paidCost) || paidCost < 0 || paidCost > 99_999_999.99) return null;
  if (typeof isOilChange !== "boolean") return null;
  return { completedDate, completedMileage, paidCost, isOilChange };
}

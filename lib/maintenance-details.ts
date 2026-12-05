export type ServicePart = { id: string; name: string; price: number; priceRecorded: boolean; owned: boolean };
export type ServiceReceipt = { id: string; filename: string; contentType: string };

export function summarizeServiceCosts(services: {
  done: boolean; completedDate?: string | null; paidCost?: number | null; cost: number | null;
}[], month: string) {
  const totals = { month: 0, paid: 0, estimated: 0 };
  for (const service of services) {
    if (service.done) {
      const cents = Math.round((service.paidCost ?? 0) * 100);
      totals.paid += cents;
      if (service.completedDate?.startsWith(month)) totals.month += cents;
    } else {
      totals.estimated += Math.round((service.cost ?? 0) * 100);
    }
  }
  return totals;
}

export function isServiceUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function servicePartIds(value: unknown) {
  if (!Array.isArray(value) || value.length > 50 || !value.every(isServiceUuid)) return null;
  return [...new Set(value.map(id => id.toLowerCase()))];
}

export function servicePlan(input: Record<string, unknown>) {
  const { title, date, notes, category } = input;
  const mileage = Number(input.mileage || 0);
  const cost = Number(input.cost || 0);
  if (typeof title !== "string" || !title.trim() || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
    || date < "1900-01-01" || date > "9999-12-31"
    || !Number.isInteger(mileage) || mileage < 0 || mileage > 2_147_483_647
    || !Number.isFinite(cost) || cost < 0 || cost > 10_000_000) return null;
  const parsedDate = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return null;
  return {
    title: title.trim().slice(0, 120),
    date, mileage, cost,
    category: typeof category === "string" ? category.slice(0, 40) : "",
    notes: typeof notes === "string" ? notes.slice(0, 500) : "",
  };
}

export const maxReceiptBytes = 2_500_000;

export function receiptContentType(content: Uint8Array) {
  if (content.length < 12) return null;
  const ascii = (from: number, to: number) => String.fromCharCode(...content.slice(from, to));
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  if (content[0] === 255 && content[1] === 216 && content[2] === 255) return "image/jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => content[index] === byte)) return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

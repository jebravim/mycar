import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

export type MaintenanceHistoryRow = {
  title: string; date: string | null; mileage: number | null; cost: number | null;
  notes: string; usedParts: string[]; receipts: string[];
};

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const odometer = new Intl.NumberFormat("pt-BR");
const pageWidth = 595.28;
const pageHeight = 841.89;
const margin = 48;
const ink = rgb(.1, .15, .11);
const muted = rgb(.32, .37, .33);
const green = rgb(.24, .38, .16);

function readable(value: string) {
  return value.normalize("NFC").replace(/[^\x20-\x7e\u00a0-\u00ff€…—–‘’“”•]/gu, " ");
}

function wrap(text: string, font: PDFFont, size: number) {
  const width = pageWidth - margin * 2;
  return text.split(/\r?\n/).flatMap(paragraph => {
    const lines: string[] = [];
    let line = "";
    for (const word of readable(paragraph).split(/\s+/).filter(Boolean)) {
      const next = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (font.widthOfTextAtSize(line + char, size) > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  });
}

async function maintenanceDocument(title: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${title} | MyCar`);
  doc.setCreator("MyCar");
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function line(text: string, font = normal, size = 11, color = ink) {
    for (const part of wrap(text, font, size)) {
      if (y < 67) {
        page = doc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
        page.drawText(`MyCar · ${title}`, { x: margin, y, size: 11, font: bold, color: green });
        y -= 29;
      }
      page.drawText(part, { x: margin, y, size, font, color });
      y -= size + 5;
    }
  }

  line("MyCar", bold, 12, green);
  y -= 9;
  line(title, bold, 24);

  return { line, normal, bold, space: (height: number) => { y -= height; },
    keepTogether: (height: number) => { if (y < height) y = 0; }, async save() {
      doc.getPages().forEach((current, index) => {
        current.drawLine({ start: { x: margin, y: 45 }, end: { x: pageWidth - margin, y: 45 }, thickness: .6, color: rgb(.84, .88, .84) });
        current.drawText(`MyCar  ·  ${index + 1}/${doc.getPageCount()}`, { x: margin, y: 29, size: 9, font: normal, color: muted });
      });
      return doc.save();
    } };
}

export async function maintenanceHistoryPdf(vehicle: string, rows: MaintenanceHistoryRow[]) {
  const { line, normal, bold, space, keepTogether, save } = await maintenanceDocument("Histórico de manutenções");
  if (vehicle) line(vehicle, normal, 12, muted);
  const totalCents = rows.reduce((total, row) => total + Math.round((row.cost ?? 0) * 100), 0);
  line(`${rows.length} ${rows.length === 1 ? "serviço concluído" : "serviços concluídos"} · Total pago registrado ${currency.format(totalCents / 100)}`, normal, 11, green);
  space(20);
  if (!rows.length) line("Nenhum serviço concluído no histórico.", normal, 11, muted);

  for (const row of rows) {
    keepTogether(132);
    line(row.title, bold, 14);
    const date = row.date ? row.date.split("-").reverse().join("/") : "Data de conclusão não informada";
    const mileage = row.mileage === null ? "" : odometer.format(row.mileage) + " km";
    const cost = row.cost === null ? "Valor pago não informado" : currency.format(row.cost);
    line([date, mileage, cost].filter(Boolean).join(" · "), normal, 11, muted);
    if (row.usedParts.length) line("Peças usadas · " + row.usedParts.join(", "));
    if (row.notes) line(row.notes);
    if (row.receipts.length) line("Comprovantes no MyCar · " + row.receipts.join(", "), normal, 10, muted);
    space(18);
  }

  return save();
}

export type WorkshopSheet = {
  title: string; vehicle?: string; date?: string; mileage?: number; estimate?: number; notes?: string;
  parts?: { name: string; owned: boolean }[];
};

export async function workshopSheetPdf(sheet: WorkshopSheet) {
  const { line, normal, bold, space, keepTogether, save } = await maintenanceDocument("Ficha para oficina");
  line(sheet.title, bold, 16);
  if (sheet.vehicle) line(sheet.vehicle, normal, 12, muted);
  if (sheet.date) line(`Data prevista · ${sheet.date.split("-").reverse().join("/")}`);
  if (sheet.mileage) line(`Quilometragem prevista · ${odometer.format(sheet.mileage)} km`);
  if (sheet.estimate !== undefined) line(`Estimativa registrada · ${currency.format(sheet.estimate)}`, normal, 11, green);
  if (sheet.notes) {
    space(12);
    keepTogether(110);
    line("O que precisa ser feito", bold, 13);
    line(sheet.notes);
  }
  for (const [title, owned] of [["Peças que vou levar", true], ["Peças que faltam", false]] as const) {
    const parts = sheet.parts?.filter(part => part.owned === owned) ?? [];
    if (!parts.length) continue;
    space(12);
    keepTogether(110);
    line(title, bold, 13);
    for (const part of parts) line(`• ${part.name}`);
  }
  return save();
}

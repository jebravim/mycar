export type ProductPreview = {
  name: string;
  image: string;
  store: string;
  price: number | null;
  status: "found" | "missing" | "blocked";
};

export function parsePartPrice(value: unknown, { allowZero = false } = {}): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim().replace(/^R\$\s*/i, "").replace(/[\s\u00a0\u202f]/g, "");
  let amount: number;
  if (/^\d+(?:[.,]\d{1,2})?$/.test(text)) {
    amount = Number(text.replace(",", "."));
  } else if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(text)) {
    amount = Number(text.replace(/\./g, "").replace(",", "."));
  } else if (/^\d{1,3}(?:,\d{3})+\.\d{1,2}$/.test(text)) {
    amount = Number(text.replace(/,/g, ""));
  } else {
    return null;
  }
  return Number.isFinite(amount) && amount >= (allowZero ? 0 : .01) && amount <= 10_000_000 ? amount : null;
}

export function partPriceMessage(status: ProductPreview["status"]) {
  if (status === "found") return "Preço encontrado na loja.";
  if (status === "blocked") return "A loja exige verificação para abrir o anúncio. Abra o link e informe o preço manualmente.";
  return "Não encontrei um preço em reais que pudesse confirmar para esta peça. Você pode informar o valor manualmente.";
}

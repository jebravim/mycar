const severeInsults = new Set([
  "arrombada", "arrombadas", "arrombado", "arrombados", "boceta", "bocetas", "caralho", "caralhos",
  "cuzada", "cuzado", "cuzao", "cuzoes", "fdp", "fodase", "foder", "fodido", "fodida",
  "porra", "porras", "pqp", "puta", "putaria", "putas", "vaitomarnocu", "viado", "vsf", "vtnc",
  "fuck", "fucking", "motherfucker",
]);

const typedSubstitutions: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s",
};
const withoutRepetitions = (value: string) => value.replace(/(.)\1+/g, "$1");
const condensedInsults = new Set(Array.from(severeInsults, withoutRepetitions));
const maskedInsult = /\b(?:p[.*]+rra|c[.*]+ralho|p[.*]+ta|f[.*]+da[ -]?se)\b/;
const insultPhrases = /\b(?:foda\s+se|vai\s+(?:se\s+foder|tomar\s+no\s+cu)|(?:seu|sua|voce\s+e(?:\s+(?:um|uma))?)\s+(?:veado|retardad[ao]))\b/;
const vehicleBreakIns = /\b(?:carro|veiculo|porta|porta[- ]malas|trava|fechadura|vidro)s?(?:\s+(?:foi|foram|ficou|esta|estava))?\s+arrombad[ao]s?\b/g;

function isInsult(word: string) {
  return severeInsults.has(word) || (/(.)\1{2}/.test(word) && condensedInsults.has(withoutRepetitions(word)));
}

export function hasInsults(value: unknown) {
  if (typeof value !== "string" || !value) return false;
  const normalized = value.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "").replace(vehicleBreakIns, " ");
  if (maskedInsult.test(normalized)) return true;

  const tokens = Array.from(normalized.matchAll(/[\p{L}\p{N}@$]+/gu), match => ({
    start: match.index,
    end: match.index + match[0].length,
    text: match[0].replace(/[013457@$]/g, char => typedSubstitutions[char]),
  }));
  if (insultPhrases.test(tokens.map(token => token.text).join(" "))) return true;
  for (const [index, token] of tokens.entries()) {
    let candidate = token.text;
    if (isInsult(candidate)) return true;
    for (let next = index + 1; next < tokens.length && candidate.length < 24; next++) {
      const previous = tokens[next - 1];
      const current = tokens[next];
      const separator = normalized.slice(previous.end, current.start);
      const separatedLetters = previous.text.length === 1 && current.text.length === 1 && /^[ \t]$/.test(separator);
      if (!separatedLetters && !/^[._*\-/]+$/.test(separator)) break;
      candidate += current.text;
      if (isInsult(candidate)) return true;
    }
  }
  return false;
}

export function insultMessage(fields: Record<string, unknown>) {
  const match = Object.entries(fields).find(([, value]) => hasInsults(value));
  return match ? `Revise ${match[0]} para retirar os xingamentos.` : null;
}

export function insultError(fields: Record<string, unknown>) {
  const message = insultMessage(fields);
  return message ? Response.json({ error: message }, { status: 422 }) : null;
}

export function visiblePublicText(value: string, replacement: string) {
  return hasInsults(value) ? replacement : value;
}

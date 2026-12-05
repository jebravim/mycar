const insults = new Set([
  "arrombada", "arrombadas", "arrombado", "arrombados", "babaca", "babacas", "boceta", "bocetas",
  "bosta", "bostas", "burra", "burro", "burros", "burras",
  "caralho", "caralhos", "corna", "corno", "cornos", "cuzada", "cuzado", "cuzao", "cuzoes",
  "escroto", "escrota", "fdp", "foda", "fodase", "foder", "fodido", "fodida", "idiota", "idiotas",
  "imbecil", "imbecis", "merda", "merdas", "otaria", "otario", "otarios", "piranha", "porra", "porras",
  "pqp", "puta", "putaria", "putas", "puto", "putos", "retardada", "retardado", "trouxa", "trouxas",
  "vadia", "vadias", "vagabunda", "vagabundo", "vaitomarnocu", "viado", "vsf", "vtnc",
  "asshole", "assholes", "bitch", "bitches", "fuck", "fucking", "motherfucker", "shit",
]);

const typedSubstitutions: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s",
};
const withoutRepetitions = (value: string) => value.replace(/(.)\1+/g, "$1");
const condensedInsults = new Set(Array.from(insults, withoutRepetitions));
const maskedInsult = /\b(?:p[.*]+rra|m[.*]+rda|c[.*]+ralho|p[.*]+ta|f[.*]+da|b[.*]+sta)\b/;
const insultPhrases = /\b(?:vai\s+(?:se\s+foder|tomar\s+no\s+cu)|(?:seu|sua|voce\s+e(?:\s+(?:um|uma))?)\s+(?:veado|animal))\b/;
const vehicleTerms = /\b(?:burro\s+d[aeo]\s+(?:partida|freio|embreagem)|(?:ponto|ignicao)(?:\s+de\s+ignicao)?\s+retardad[ao]|(?:carro|veiculo|porta|porta[- ]malas|trava|fechadura|vidro)(?:\s+(?:foi|ficou|esta|estava))?\s+arrombad[ao])\b/g;

function isInsult(word: string) {
  return insults.has(word) || (/(.)\1{2}/.test(word) && condensedInsults.has(withoutRepetitions(word)));
}

export function hasInsults(value: unknown) {
  if (typeof value !== "string" || !value) return false;
  const normalized = value.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}]/gu, "").replace(vehicleTerms, " ");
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

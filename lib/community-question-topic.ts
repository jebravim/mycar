import { communitySearchWords, type CommunityQuestionTopic } from "./community.ts";

const signals: {
  topic: CommunityQuestionTopic;
  patterns: [RegExp, number][];
}[] = [
  { topic: "manutencao", patterns: [
    [/\b(?:falhas?|falha(?:ndo)?|vazamentos?|vazando|superaquecimento|barulhos?|ruidos?|trepidando|vibracao|luz (?:no|do) painel|diagnostico)\b/, 5],
    [/\b(?:manutencao|revisao|troca(?:r)?|trocando|reparar|consertar|sangria|alinhamento|balanceamento)\b/, 3],
    [/\b(?:oleo|lubrificacao|arrefecimento|fluido|viscosidade|5w-40|5w-30)\b/, 2],
  ] },
  { topic: "pecas", patterns: [
    [/\b(?:comprar|compro|quanto custa|onde encontro|onde achar|preco|loja|vendedor)\b/, 4],
    [/\b(?:compativel|compatibilidade|serve|encaixa|codigo da peca|referencia da peca|oem)\b/, 3],
    [/\b(?:pecas?|pastilhas?|filtros?|amortecedores?|baterias?|pneus?|correias?|velas?|embreagem|bicos injetores|cubos?|mangueiras?|rolamentos?|espacadores?)\b/, 2],
  ] },
  { topic: "projetos", patterns: [
    [/\b(?:projetos?|personalizar|customizar|modificar|rebaixar|turbinar|remap|stage [1-4]|suspensao esportiva|swap|upgrade)\b/, 5],
  ] },
  { topic: "experiencias", patterns: [
    [/\b(?:experiencias?|relatos?|recomendariam|vale a pena|como foi|opiniao|opinioes|avaliacoes?)\b/, 2],
  ] },
];

export function inferCommunityQuestionTopic(body: string): CommunityQuestionTopic | null {
  const text = communitySearchWords(body).join(" ");
  const [best, second] = signals.map(({ topic, patterns }) => ({
    topic,
    score: patterns.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0),
  })).sort((a, b) => b.score - a.score);
  return best.score > second.score ? best.topic : null;
}

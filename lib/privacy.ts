export const termsVersion = "2026-12-05.1";
export const noticeVersion = "2026-12-05.1";

export const privacyRequestKinds = {
  access: "Confirmar o tratamento ou acessar meus dados",
  correct: "Corrigir meus dados",
  portable: "Solicitar portabilidade dos dados",
  delete: "Pedir exclusão de dados ou da conta",
  restrict: "Pedir bloqueio ou anonimização de dados",
  sharing: "Saber com quem meus dados são compartilhados",
  oppose: "Opor-me a um tratamento de dados",
  consent: "Revogar consentimento ou saber quais escolhas tenho",
  review: "Pedir revisão de uma decisão exclusivamente automatizada",
  other: "Outro pedido de privacidade",
} as const;

export const privacyRequestStatuses = {
  pending: "Recebido",
  in_progress: "Em análise",
  completed: "Respondido",
} as const;

export type PrivacyRequest = {
  id: string;
  kind: keyof typeof privacyRequestKinds;
  detail: string;
  status: keyof typeof privacyRequestStatuses;
  response: string | null;
  createdAt: string;
  updatedAt: string;
};

export function validLegalAcceptance(input: unknown) {
  if (typeof input !== "object" || input === null) return false;
  return "terms" in input && input.terms === termsVersion
    && "notice" in input && input.notice === noticeVersion
    && "adult" in input && input.adult === true;
}

export function legalDestination(destination: unknown) {
  if (typeof destination !== "string") return "/dashboard";
  if (destination === "/gestao" || destination === "/privacidade/pedidos") return destination;
  if (/^\/dashboard(?:[?#][A-Za-z0-9_.~%&=#-]{1,240})?$/.test(destination)) return destination;
  return "/dashboard";
}

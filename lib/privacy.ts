const termsVersion = "2026-12-06.1";
const noticeVersion = "2026-12-06.1";
export const betaPrivacyEmail = "mycar.privacidade@gmail.com";

export function legalVersions(published: boolean) {
  const suffix = published ? "" : "-beta";
  return { terms: termsVersion + suffix, notice: noticeVersion + suffix };
}

export type LegalVersions = ReturnType<typeof legalVersions>;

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

export function legalAcceptanceFields(form: FormData, versions: LegalVersions) {
  return {
    terms: form.has("terms") ? versions.terms : null,
    notice: form.has("notice") ? versions.notice : null,
    adult: form.has("terms"),
    termsRead: form.has("terms-read"),
    noticeRead: form.has("notice-read"),
  };
}

export function validLegalAcceptance(input: unknown, versions: LegalVersions) {
  if (typeof input !== "object" || input === null) return false;
  return "terms" in input && input.terms === versions.terms
    && "notice" in input && input.notice === versions.notice
    && "adult" in input && input.adult === true
    && "termsRead" in input && input.termsRead === true
    && "noticeRead" in input && input.noticeRead === true;
}

export function legalDestination(destination: unknown) {
  if (typeof destination !== "string") return "/dashboard";
  if (destination === "/gestao" || destination === "/privacidade/pedidos") return destination;
  if (/^\/dashboard(?:[?#][A-Za-z0-9_.~%&=#-]{1,240})?$/.test(destination)) return destination;
  return "/dashboard";
}

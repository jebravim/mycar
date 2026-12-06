import assert from "node:assert/strict";
import { test } from "node:test";
import { appErrorText } from "../lib/app-errors.ts";
import { authFailureKey, authFeedbackText } from "../lib/auth-feedback.ts";
import { pickErrorLanguage } from "../lib/error-language.ts";

test("usa a primeira preferência de idioma compatível sem pedir localização", () => {
  assert.equal(pickErrorLanguage(["es-MX", "pt-BR"]), "es");
  assert.equal(pickErrorLanguage(["fr-FR", "en-GB"]), "en");
  assert.equal(pickErrorLanguage(["pt-PT"]), "pt-BR");
  assert.equal(pickErrorLanguage(["ja-JP"]), "pt-BR");
});

test("reconhece variantes do aviso do provedor mesmo quando chega como exceção sem código", () => {
  assert.equal(authFailureKey({ status: 403, code: "EMAIL_NOT_VERIFIED" }, "signin"), "emailUnverified");
  assert.equal(authFailureKey({ code: "EMAIL_VERIFICATION_REQUIRED" }, "signin"), "emailUnverified");
  assert.equal(authFailureKey(new Error("Email verification required"), "signin"), "emailUnverified");
  assert.equal(authFailureKey(new Error("Email not verified."), "signin"), "emailUnverified");
  assert.equal(authFailureKey({ status: 403, code: "BANNED_USER" }, "signin"), "retry");
});

test("erros de código, credenciais e recuperação têm mensagens na língua selecionada", () => {
  assert.equal(authFailureKey({ code: "INVALID_OTP", status: 400 }, "verify"), "invalidCode");
  assert.equal(authFailureKey({ code: "INVALID_EMAIL_OR_PASSWORD", status: 401 }, "signin"), "invalidCredentials");
  assert.equal(authFailureKey({ code: "INVALID_TOKEN", status: 400 }, "reset"), "resetLinkExpired");
  assert.equal(authFailureKey({ status: 429 }, "resend"), "tooManyAttempts");
  assert.match(authFeedbackText("emailUnverified", "pt-BR"), /precisa de confirmação/);
  assert.match(authFeedbackText("invalidCode", "es"), /código es incorrecto/);
  assert.match(authFeedbackText("resetLinkExpired", "en"), /recovery link has expired/);
});

test("traduz os erros conhecidos do app e protege detalhes não mapeados no fallback", () => {
  assert.equal(appErrorText("Publicação indisponível.", "es"), "La publicación no está disponible.");
  assert.equal(appErrorText("Informe um custo válido em reais.", "en"), "Enter a valid amount in Brazilian reais.");
  assert.match(appErrorText("Load failed", "pt-BR"), /Confira sua internet/);
  assert.match(appErrorText("Erro interno não mapeado", "es"), /No pudimos completar/);
});

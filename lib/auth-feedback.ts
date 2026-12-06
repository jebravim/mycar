import type { ErrorLanguage } from "./error-language.ts";

const feedback = {
  emailUnverified: [
    "Seu e-mail ainda precisa de confirmação. Insira o código recebido ou solicite um novo abaixo.",
    "Confirm your email to continue. Enter the code you received or request a new one below.",
    "Confirma tu correo para continuar. Ingresa el código recibido o solicita otro abajo.",
  ],
  codeSent: [
    "Confira sua caixa de entrada e a pasta de spam. Use o código mais recente.",
    "Check your inbox and spam folder. Use the most recent code.",
    "Revisa tu bandeja de entrada y la carpeta de correo no deseado. Usa el código más reciente.",
  ],
  emailVerified: [
    "E-mail confirmado. Entre na sua conta para continuar.",
    "Email verified. Sign in to continue.",
    "Correo confirmado. Inicia sesión para continuar.",
  ],
  invalidCode: [
    "O código está incorreto ou expirou. Você pode solicitar outro.",
    "The code is incorrect or has expired. You can request a new one.",
    "El código es incorrecto o caducó. Puedes solicitar uno nuevo.",
  ],
  sendCodeFailed: [
    "Não foi possível enviar um código agora. Tente novamente em alguns instantes.",
    "We couldn't send a code right now. Try again in a moment.",
    "No pudimos enviar un código en este momento. Inténtalo de nuevo en unos instantes.",
  ],
  tooManyAttempts: [
    "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    "Too many attempts. Wait a few minutes and try again.",
    "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
  ],
  invalidCredentials: [
    "Confira seu e-mail e sua senha e tente novamente.",
    "Check your email and password and try again.",
    "Revisa tu correo y tu contraseña y vuelve a intentarlo.",
  ],
  legalAcceptance: [
    "Leia os documentos e confirme os dois campos para criar sua conta.",
    "Read the documents and check both boxes to create your account.",
    "Lee los documentos y marca las dos casillas para crear tu cuenta.",
  ],
  inappropriateName: [
    "Escolha um nome sem linguagem ofensiva.",
    "Choose a name without offensive language.",
    "Elige un nombre sin lenguaje ofensivo.",
  ],
  invalidEmail: [
    "Informe um endereço de e-mail válido.",
    "Enter a valid email address.",
    "Ingresa una dirección de correo válida.",
  ],
  invalidPassword: [
    "Use uma senha de 8 a 128 caracteres.",
    "Use a password between 8 and 128 characters.",
    "Usa una contraseña de 8 a 128 caracteres.",
  ],
  resetLinkExpired: [
    "O link de recuperação expirou ou já foi usado. Solicite um novo.",
    "The recovery link has expired or was already used. Request a new one.",
    "El enlace de recuperación caducó o ya se usó. Solicita uno nuevo.",
  ],
  resetSent: [
    "Se houver uma conta com esse e-mail, você receberá um link para redefinir a senha.",
    "If there's an account with that email, you'll receive a password reset link.",
    "Si hay una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.",
  ],
  passwordUpdated: [
    "Senha atualizada. Entre com a nova senha.",
    "Password updated. Sign in with your new password.",
    "Contraseña actualizada. Inicia sesión con la nueva contraseña.",
  ],
  signOutFailed: [
    "Não foi possível sair da conta agora. Tente novamente.",
    "We couldn't sign you out. Try again.",
    "No pudimos cerrar tu sesión. Inténtalo de nuevo.",
  ],
  accountBlocked: [
    "Seu acesso ao MyCar foi bloqueado pela gestão.",
    "The moderation team blocked your access to MyCar.",
    "El equipo de moderación bloqueó tu acceso a MyCar.",
  ],
  sessionEnded: [
    "Sua sessão foi encerrada. Entre novamente para continuar.",
    "Your session ended. Sign in again to continue.",
    "Tu sesión terminó. Vuelve a iniciar sesión para continuar.",
  ],
  connection: [
    "Não foi possível conectar. Confira sua internet e tente novamente.",
    "Couldn't connect. Check your internet connection and try again.",
    "No se pudo conectar. Revisa tu conexión a Internet e inténtalo de nuevo.",
  ],
  retry: [
    "Não foi possível concluir. Tente novamente em alguns instantes.",
    "We couldn't complete this request. Try again in a moment.",
    "No pudimos completar la solicitud. Inténtalo de nuevo en unos instantes.",
  ],
} satisfies Record<string, readonly [string, string, string]>;

export type AuthFeedback = keyof typeof feedback;

export function authFeedbackText(key: AuthFeedback, language: ErrorLanguage) {
  return feedback[key][language === "en" ? 1 : language === "es" ? 2 : 0];
}

type AuthOperation = "signin" | "signup" | "verify" | "forgot" | "reset" | "resend";

export function authFailureKey(failure: unknown, operation: AuthOperation): AuthFeedback {
  const details = typeof failure === "object" && failure !== null
    ? failure as { code?: unknown; status?: unknown; statusCode?: unknown; message?: unknown }
    : undefined;
  const code = typeof details?.code === "string" ? details.code.trim().toUpperCase() : "";
  const status = details?.status ?? details?.statusCode;
  const message = typeof details?.message === "string" ? details.message : typeof failure === "string" ? failure : "";
  if (code === "EMAIL_NOT_VERIFIED" || code === "EMAIL_VERIFICATION_REQUIRED"
    || /\bemail (?:verification required|(?:is )?not verified)\b/i.test(message)) return "emailUnverified";
  if (Number(status) === 429 || code === "TOO_MANY_REQUESTS" || /\b(?:too many requests|rate limit exceeded)\b/i.test(message)) {
    return "tooManyAttempts";
  }
  if (code === "LEGAL_ACCEPTANCE_REQUIRED") return "legalAcceptance";
  if (code === "INAPPROPRIATE_LANGUAGE") return "inappropriateName";
  if (code === "INVALID_EMAIL") return "invalidEmail";
  if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") return "invalidPassword";
  if (/\b(?:failed to fetch|load failed|networkerror|network request failed)\b/i.test(message)) return "connection";
  if (operation === "resend") return "sendCodeFailed";
  if (operation === "reset" && (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED")) return "resetLinkExpired";
  if (operation === "verify" && (Number(status) === 400 || Number(status) === 403 || code === "INVALID_OTP" || code === "OTP_EXPIRED")) {
    return "invalidCode";
  }
  if (operation === "signin" && (
    Number(status) === 401 || code === "INVALID_EMAIL_OR_PASSWORD" || /\binvalid email or password\b/i.test(message)
  )) return "invalidCredentials";
  return "retry";
}

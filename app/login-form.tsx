
"use client";

import { FormEvent, useState } from "react";
import { authClient } from "@/lib/auth/client";
import { LegalAgreement, type AgreementDocuments } from "@/app/legal-agreement";
import { legalAcceptanceFields, validLegalAcceptance, type LegalVersions } from "@/lib/privacy";

type Mode = "signin" | "signup" | "verify" | "forgot" | "reset";

const titles: Record<Mode, string> = {
  signin: "Entre na sua garagem",
  signup: "Crie sua conta",
  verify: "Confirme seu e-mail",
  forgot: "Recupere sua senha",
  reset: "Crie uma nova senha",
};
const submitText: Record<Mode, string> = {
  signin: "Entrar no aplicativo",
  signup: "Criar minha conta",
  verify: "Confirmar código",
  forgot: "Enviar link de recuperação",
  reset: "Salvar nova senha",
};

function authError(code: string | undefined, status: number | undefined, mode: Mode) {
  if (status === 429) return "Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.";
  if (code === "LEGAL_ACCEPTANCE_REQUIRED") return "Leia os documentos e confirme os campos para criar a conta.";
  if (code === "INAPPROPRIATE_LANGUAGE") return "Escolha um nome sem linguagem ofensiva.";
  if (mode === "verify") return "O código está incorreto ou expirou. Você pode pedir outro código.";
  if (mode === "reset") return code === "INVALID_TOKEN" ? "O link expirou. Solicite outro link para trocar sua senha." : "Use uma senha de 8 a 128 caracteres.";
  if (mode === "signin") return "Confira o e-mail e a senha e tente novamente.";
  return "Não foi possível concluir. Tente novamente em alguns instantes.";
}

export default function LoginForm({ destination, verificationEmail, resetToken, invalidReset, access, documents, versions }: {
  destination: string; verificationEmail: string; resetToken: string; invalidReset: boolean;
  documents: AgreementDocuments; versions: LegalVersions;
  access?: "active" | "signed-out" | "unverified" | "banned" | "expired";
}) {
  const [mode, setMode] = useState<Mode>(resetToken ? "reset" : invalidReset ? "forgot" : verificationEmail ? "verify" : "signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState(verificationEmail);
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [code, setCode] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(invalidReset ? "O link expirou. Solicite um novo link de recuperação." : "");
  const [loading, setLoading] = useState(false);
  const blocked = access === "banned" || access === "expired";
  const showAuthTabs = mode === "signin" || mode === "signup";

  function switchMode(next: Mode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setPasswordVisible(false);
    setCode("");
    if (mode === "reset" || invalidReset) window.history.replaceState(null, "", "/");
  }

  async function sendCode(address: string) {
    const result = await authClient.sendVerificationEmail({ email: address, callbackURL: window.location.origin + "/" });
    if (result.error) throw new Error(result.error.status === 429
      ? "Muitas tentativas. Aguarde antes de solicitar outro código."
      : "Não foi possível enviar o código agora. Tente novamente em alguns instantes.");
    setMessage("Se o e-mail puder ser confirmado, o código chegará em alguns instantes.");
  }

  async function resend() {
    setError("");
    setMessage("");
    setLoading(true);
    try {
      await sendCode(email.trim().toLowerCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível enviar o código.");
    } finally {
      setLoading(false);
    }
  }

  async function leave() {
    setLoading(true);
    try {
      const { error: signOutError } = await authClient.signOut();
      if (signOutError) throw new Error();
      window.location.replace("/");
    } catch {
      setLoading(false);
      setError("Não foi possível sair agora. Tente novamente.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const acceptance = legalAcceptanceFields(new FormData(event.currentTarget), versions);
    if (mode === "signup" && !validLegalAcceptance(acceptance, versions)) {
      setError("Leia os dois documentos e confirme os campos para criar a conta.");
      return;
    }
    setError("");
    setMessage("");
    setLoading(true);
    const address = email.trim().toLowerCase();
    try {
      if (mode === "forgot") {
        const { error: failure } = await authClient.requestPasswordReset({ email: address, redirectTo: window.location.origin + "/" });
        if (failure && failure.status !== 404) throw new Error(authError(failure.code, failure.status, mode));
        setMessage("Se houver uma conta com esse e-mail, você receberá um link para redefinir a senha.");
        return;
      }
      if (mode === "reset") {
        const { error: failure } = await authClient.resetPassword({ newPassword: password, token: resetToken });
        if (failure) throw new Error(authError(failure.code, failure.status, mode));
        await authClient.signOut();
        switchMode("signin");
        setMessage("Senha atualizada. Entre com a nova senha.");
        return;
      }
      if (mode === "verify") {
        const { error: failure } = await authClient.emailOtp.verifyEmail({ email: address, otp: code.trim() });
        if (failure) throw new Error(authError(failure.code, failure.status, mode));
        const { data } = await authClient.getSession();
        if (data?.session) {
          window.location.replace(destination);
          return;
        }
        switchMode("signin");
        setMessage("E-mail confirmado. Entre na sua conta para continuar.");
        return;
      }
      const { data, error: failure } = mode === "signin"
        ? await authClient.signIn.email({ email: address, password, rememberMe })
        : await authClient.signUp.email({ name: name.trim() || "Motorista", email: address, password }, {
          headers: {
            "X-MyCar-Terms": acceptance.terms ?? "",
            "X-MyCar-Notice": acceptance.notice ?? "",
            "X-MyCar-Adult": acceptance.adult ? "yes" : "",
            "X-MyCar-Terms-Read": acceptance.termsRead ? "yes" : "",
            "X-MyCar-Notice-Read": acceptance.noticeRead ? "yes" : "",
          },
        });
      if (failure?.code === "EMAIL_NOT_VERIFIED" || (mode === "signup" && data?.user && !data.user.emailVerified)) {
        switchMode("verify");
        if (mode === "signin") await sendCode(address);
        else setMessage("Confira sua caixa de entrada ou solicite um código abaixo.");
        return;
      }
      if (failure) throw new Error(authError(failure.code, failure.status, mode));
      window.location.replace(destination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível continuar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-showcase">
        <div className="login-brand"><span className="brand-icon">M</span><span><b>MyCar</b></span></div>
        <div className="login-copy">
          <span className="login-kicker">SUA GARAGEM, ORGANIZADA</span>
          <h1>Cuide do seu carro sem depender da memória.</h1>
          <p>Manutenções, peças, preços e a história do seu veículo em um lugar seguro.</p>
          <div className="login-benefits"><span>✓ Dados sincronizados</span><span>✓ Acesso de qualquer aparelho</span><span>✓ Alertas por data e km</span></div>
        </div>
        <div className="login-car" aria-hidden="true">▰</div>
      </section>
      <section className="login-panel">
        <div className="login-box">
          <span className="mobile-logo"><b>MyCar</b></span>
          <h2>{blocked ? (access === "banned" ? "Conta bloqueada" : "Sessão encerrada") : titles[mode]}</h2>
          {blocked ? (
            <div className="auth-form">
              <p>{access === "banned" ? "Seu acesso ao MyCar foi bloqueado pela gestão." : "Entre novamente para continuar."}</p>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="primary-button large" disabled={loading} onClick={leave}>Voltar para a tela de login</button>
            </div>
          ) : (
            <>
              {showAuthTabs && <div className="auth-tabs">
                <button className={mode === "signin" ? "active" : ""} aria-pressed={mode === "signin"} onClick={() => switchMode("signin")}>Entrar</button>
                <button className={mode === "signup" ? "active" : ""} aria-pressed={mode === "signup"} onClick={() => switchMode("signup")}>Criar conta</button>
              </div>}
              <form onSubmit={submit} className="auth-form">
                {mode === "signup" && <label>Seu nome<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={80} required /></label>}
                {mode !== "reset" && <label>E-mail<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required readOnly={mode === "verify"} /></label>}
                {(showAuthTabs || mode === "reset") && <div className="auth-password">
                  <label htmlFor="auth-password">{mode === "reset" ? "Nova senha" : "Senha"}</label>
                  <div className="auth-password-control">
                    <input id="auth-password" name="password" type={passwordVisible ? "text" : "password"} value={password}
                      onChange={event => setPassword(event.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      autoCapitalize="none" spellCheck={false} minLength={mode === "signin" ? undefined : 8} maxLength={128} required />
                    <button type="button" className="ghost-button auth-password-toggle" aria-controls="auth-password"
                      aria-label={passwordVisible ? "Ocultar senha" : "Mostrar senha"} onClick={() => setPasswordVisible(value => !value)}>
                      {passwordVisible ? "Ocultar" : "Mostrar"}
                    </button>
                  </div>
                </div>}
                {mode === "verify" && <label>Código de confirmação<input value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>}
                {mode === "signup" && <LegalAgreement documents={documents} />}
                {mode === "signin" && <label className="remember-session">
                  <input type="checkbox" name="rememberMe" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} />
                  Manter-me conectado neste dispositivo
                </label>}
                {error && <p className="form-error" role="alert">{error}</p>}
                {message && <p className="login-subtitle" role="status">{message}</p>}
                <button className="primary-button large" disabled={loading}>{loading ? "Aguarde..." : submitText[mode]}</button>
                {mode === "signin" && <button type="button" className="secondary-button" disabled={loading} onClick={() => switchMode("forgot")}>Esqueci minha senha</button>}
                {mode === "verify" && <button type="button" className="secondary-button" disabled={loading} onClick={resend}>Enviar novo código</button>}
                {!showAuthTabs && <button type="button" className="secondary-button" disabled={loading}
                  onClick={access === "unverified" ? leave : () => switchMode(mode === "reset" ? "forgot" : "signin")}>
                  {access === "unverified" ? "Usar outra conta" : mode === "reset" ? "Solicitar outro link" : "Voltar para o login"}
                </button>}
              </form>
            </>
          )}
          <nav className="legal-links" aria-label="Documentos do MyCar">
            <a href="/termos">Termos de Uso</a><a href="/privacidade">Privacidade</a>
          </nav>
        </div>
      </section>
    </main>
  );
}

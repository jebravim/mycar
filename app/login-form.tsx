"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { ThemeToggle } from "./theme-toggle";

export default function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = mode === "signin"
        ? await authClient.signIn.email({ email, password, rememberMe })
        : await authClient.signUp.email({ name: name.trim() || "Motorista", email, password });
      if (result.error) throw new Error(result.error.message || "Não foi possível entrar");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Confira seus dados e tente novamente.");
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
          <div className="login-heading"><p className="eyebrow">BEM-VINDO</p><ThemeToggle/></div>
          <h2>{mode === "signin" ? "Entre na sua garagem" : "Crie sua conta"}</h2>
          <p className="login-subtitle">{mode === "signin" ? "Continue de onde parou." : "Leva menos de um minuto."}</p>

          <div className="auth-tabs" role="tablist">
            <button className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setError(""); }}>Entrar</button>
            <button className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setError(""); }}>Criar conta</button>
          </div>

          <form onSubmit={submit} className="auth-form">
            {mode === "signup" && <label>Seu nome<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" required placeholder="Como podemos chamar você?"/></label>}
            <label>E-mail<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required placeholder="voce@email.com"/></label>
            <label>Senha<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required placeholder="Mínimo de 8 caracteres"/></label>
            {mode === "signin" && (
              <label className="remember-session">
                <input type="checkbox" name="rememberMe" checked={rememberMe} onChange={event => setRememberMe(event.target.checked)} />
                Manter-me conectado neste dispositivo
              </label>
            )}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="primary-button large" disabled={loading}>{loading ? "Aguarde..." : mode === "signin" ? "Entrar no aplicativo" : "Criar minha conta"}</button>
          </form>
          <p className="privacy-note">Seus dados são protegidos e separados por conta.</p>
        </div>
      </section>
    </main>
  );
}

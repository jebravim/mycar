import { redirect } from "next/navigation";
import { connection } from "next/server";
import { accountSession } from "@/lib/session";
import { privacyController } from "@/lib/privacy-server";
import { betaPrivacyEmail } from "@/lib/privacy";
import PrivacyRequests from "./requests";

export const metadata = { title: "Meus dados e privacidade | MyCar" };

export default async function PrivacyRequestsPage() {
  await connection();
  const [account, controller] = await Promise.all([accountSession({ allowPendingLegal: true }), privacyController()]);
  if (account.status !== "active" || !account.verified) redirect("/?view=privacidade-pedidos");

  return <main className="legal-page">
    <nav className="legal-links" aria-label="Navegação">
      <a href="/privacidade">Aviso de Privacidade</a>
      <a className="ghost-button legal-back" href="/dashboard?view=garagem" aria-label="Voltar à Garagem">
        <span aria-hidden="true">←</span> Voltar
      </a>
    </nav>
    <section className="panel legal-content">
      <h1>Meus dados e privacidade</h1>
      <p>Você pode consultar seus dados básicos e registrar um pedido de privacidade gratuitamente.</p>
      <dl className="legal-account"><dt>Nome na conta</dt><dd>{account.name}</dd><dt>E-mail confirmado</dt><dd>{account.email}</dd></dl>
      <p>Se preferir, escreva para <a href={"mailto:" + (controller?.email ?? betaPrivacyEmail)}>{controller?.email ?? betaPrivacyEmail}</a>.</p>
    </section>
    <PrivacyRequests />
  </main>;
}

import { connection } from "next/server";
import { PrivacyNoticeContent } from "@/app/legal-documents";
import { privacyController } from "@/lib/privacy-server";

export const metadata = { title: "Aviso de Privacidade | MyCar" };

export default async function PrivacyNotice() {
  await connection();
  const controller = await privacyController();

  return <main className="legal-page">
    <nav className="legal-links" aria-label="Navegação">
      <a href="/">MyCar</a><a href="/termos">Termos de Uso</a><a href="/privacidade/pedidos">Meus dados e privacidade</a>
    </nav>
    <article className="panel legal-content"><PrivacyNoticeContent controller={controller} /></article>
  </main>;
}

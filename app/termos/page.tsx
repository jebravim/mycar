import { connection } from "next/server";
import { TermsContent } from "@/app/legal-documents";
import { privacyController } from "@/lib/privacy-server";

export const metadata = { title: "Termos de Uso | MyCar" };

export default async function TermsOfUse() {
  await connection();
  const controller = await privacyController();
  return <main className="legal-page">
    <nav className="legal-links" aria-label="Navegação">
      <a href="/">MyCar</a><a href="/privacidade">Aviso de Privacidade</a><a href="/privacidade/pedidos">Meus dados e privacidade</a>
    </nav>
    <article className="panel legal-content"><TermsContent controller={controller} /></article>
  </main>;
}

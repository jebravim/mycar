import { connection } from "next/server";
import { termsVersion } from "@/lib/privacy";
import { privacyController } from "@/lib/privacy-server";

export const metadata = { title: "Termos de Uso | MyCar" };

export default async function TermsOfUse() {
  await connection();
  const controller = await privacyController();
  return <main className="legal-page">
    <nav className="legal-links" aria-label="Navegação">
      <a href="/">MyCar</a><a href="/privacidade">Aviso de Privacidade</a><a href="/privacidade/pedidos">Meus dados e privacidade</a>
    </nav>
    <article className="panel legal-content">
      <h1>Termos de Uso</h1>
      <p className="legal-version">Versão {termsVersion}{!controller && " · Em preparação"}</p>
      {controller && <p>O MyCar é operado por {controller.name}{controller.cnpj && ` · CNPJ ${controller.cnpj}`}.</p>}
      <p>O MyCar permite organizar veículos, peças e manutenções, acompanhar lembretes e participar da Comunidade. Estes Termos se aplicam à sua conta e ao uso do aplicativo.</p>

      <h2>Conta e idade mínima</h2>
      <p>Para criar uma conta, tenha 18 anos ou mais e informe um e-mail ao qual tenha acesso. Mantenha sua senha e sua chave de acesso, quando usada, protegidas. Você pode encerrar sessões em outros aparelhos nas configurações.</p>

      <h2>Cuidados com o veículo e links de peças</h2>
      <p>As informações do aplicativo, da Motul e da Comunidade ajudam no planejamento. Confira a versão e a motorização do veículo, o manual do fabricante e, quando necessário, a orientação de um profissional antes de realizar uma manutenção. Os alertas dependem das permissões e do funcionamento do aparelho e do navegador.</p>
      <p>Preços, disponibilidade, frete e condições podem mudar na loja. Confira a oferta antes de comprar. Links e recomendações da Comunidade levam a serviços ou ofertas de terceiros, que têm suas próprias condições.</p>

      <h2>Publicações e convivência</h2>
      <p>Publique apenas material que você tenha direito de compartilhar. Você mantém seus direitos sobre o conteúdo. Ao publicar, você permite ao MyCar armazenar e exibir aquele conteúdo na Comunidade para prestar o serviço, enquanto a publicação estiver disponível, respeitadas as retenções legais e de segurança aplicáveis.</p>
      <p>São proibidos ameaças, assédio, discriminação, conteúdo sexual explícito, fraude, spam, violações de direitos de terceiros e divulgação indevida de informações pessoais. Use a denúncia disponível nas publicações e nos comentários para avisar a moderação.</p>

      <h2>Moderação e encerramento</h2>
      <p>A moderação pode advertir, ocultar conteúdo, suspender interações na Comunidade ou bloquear uma conta conforme a gravidade e a reincidência. Medidas podem ser imediatas em casos urgentes. Você pode pedir esclarecimento e revisão usando o canal de contato do MyCar.</p>
      <p>Você pode parar de usar o serviço a qualquer momento e pedir exclusão da conta em <a href="/privacidade/pedidos">Meus dados e privacidade</a>. As condições de tratamento, retenção e atendimento estão descritas no <a href="/privacidade">Aviso de Privacidade</a>.</p>

      <h2>Alterações e contato</h2>
      <p>Mudanças relevantes nestes Termos serão apresentadas no aplicativo. Aplicam-se as leis brasileiras e continuam valendo os direitos previstos na legislação de proteção de dados e de defesa do consumidor, quando aplicáveis.</p>
      {controller ? <p>Para entrar em contato, escreva a <a href={"mailto:" + controller.email}>{controller.email}</a>.</p>
        : <p>O canal público de contato está em preparação. Se você tem uma conta, o <a href="/privacidade/pedidos">canal de privacidade no app</a> permite registrar pedidos sobre seus dados.</p>}
    </article>
  </main>;
}

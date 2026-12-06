import { connection } from "next/server";
import { noticeVersion } from "@/lib/privacy";
import { privacyController } from "@/lib/privacy-server";

export const metadata = { title: "Aviso de Privacidade | MyCar" };

export default async function PrivacyNotice() {
  await connection();
  const controller = await privacyController();

  return <main className="legal-page">
    <nav className="legal-links" aria-label="Navegação">
      <a href="/">MyCar</a><a href="/termos">Termos de Uso</a><a href="/privacidade/pedidos">Meus dados e privacidade</a>
    </nav>
    <article className="panel legal-content">
      <h1>Aviso de Privacidade</h1>
      <p className="legal-version">Versão {noticeVersion}{!controller && " · Em preparação"}</p>
      <p>O MyCar ajuda você a organizar veículos, peças e manutenções e a participar de uma comunidade automotiva. Este aviso explica quais dados usamos, para quê e como você pode exercer seus direitos.</p>

      <h2>Quem responde pelos dados</h2>
      {controller ? <p>{controller.name}{controller.cnpj && ` · CNPJ ${controller.cnpj}`}. O canal de privacidade atende em <a href={"mailto:" + controller.email}>{controller.email}</a>.</p>
        : <p>A identificação do responsável e o canal público de contato estão em preparação. Se você tem uma conta, já pode registrar um pedido em <a href="/privacidade/pedidos">Meus dados e privacidade</a>.</p>}

      <h2>Dados usados e por quê</h2>
      <ul>
        <li><strong>Conta e segurança.</strong> Nome, e-mail, confirmação de e-mail, sessões e informações técnicas de acesso ajudam a criar a conta, recuperar a senha e evitar abuso. O serviço de autenticação processa a senha de forma protegida. O MyCar registra a versão dos documentos que você confirmou e a data.</li>
        <li><strong>Garagem, Serviços e Peças.</strong> Dados como modelo, motor, placa, quilometragem, fotos, notas, comprovantes, custos e links são usados para guardar seu histórico, planejar serviços, consultar preços e sugerir informações de manutenção. Você escolhe o que adicionar, além dos dados básicos necessários para usar cada recurso.</li>
        <li><strong>Comunidade.</strong> Outros usuários podem ver o nome exibido ou a página com que você publica, além do conteúdo que você escolheu compartilhar. O que você guarda na Garagem e em Peças permanece na sua conta até que você escolha compartilhar informações. Usamos também interações, comentários, denúncias e registros de moderação para operar a Comunidade e aplicar suas regras.</li>
        <li><strong>Notificações.</strong> Ativar alertas é opcional. Quando você autoriza o navegador a receber notificações, usamos a inscrição do aparelho para entregar os avisos escolhidos. Você pode desativá-los nas configurações do MyCar ou nas permissões do aparelho.</li>
        <li><strong>Pedidos de privacidade.</strong> Usamos sua identificação e as informações necessárias para responder aos seus pedidos e documentar o atendimento. Evite incluir senhas, documentos completos ou dados sensíveis na descrição.</li>
      </ul>
      <p>As funcionalidades solicitadas por você são tratadas para executar o serviço. Para proteger contas, prevenir abuso e aplicar as regras da Comunidade, podemos usar o legítimo interesse quando o tratamento for necessário e respeitar seus direitos. Também tratamos dados para cumprir obrigações aplicáveis e exercer direitos em processos. Quando um uso depender de consentimento, a escolha será apresentada separadamente e poderá ser revogada. A confirmação de leitura deste aviso registra que ele foi apresentado.</p>

      <h2>Cookies e armazenamento no aparelho</h2>
      <p>Usamos cookies de segurança e de sessão para autenticar sua conta. Você pode escolher manter a sessão aberta neste aparelho. O MyCar também guarda preferências locais, como o tema, e arquivos públicos necessários para a instalação e a tela offline do aplicativo. As páginas com dados da conta precisam de acesso à internet.</p>

      <h2>Compartilhamento e transferência internacional</h2>
      <p>Usamos a Vercel para hospedagem e a Neon para banco de dados, autenticação e e-mails de conta. O serviço de notificações do navegador recebe o necessário para entregar os alertas que você pediu. Pessoas autorizadas acessam os dados que precisam para dar suporte, cuidar da segurança, moderar a Comunidade ou responder aos seus pedidos. Dados também podem ser fornecidos quando houver obrigação legal ou ordem válida.</p>
      <p>A consulta de óleo usa dados técnicos do veículo com a Motul. A consulta de peças acessa o endereço da loja que você informou para buscar informações da oferta. Ao abrir links de outras empresas, aplicam-se as políticas desses serviços. Evite colar links privados ou que contenham credenciais ou códigos de acesso.</p>
      <p>A infraestrutura de hospedagem e autenticação pode processar dados fora do Brasil, inclusive nos Estados Unidos. As transferências devem se limitar ao necessário e seguir os mecanismos previstos na LGPD e na regulamentação da ANPD. Você pode pedir informações sobre destinatários, países e salvaguardas pelo canal de privacidade.</p>

      <h2>Quanto tempo guardamos dados</h2>
      <p>Os dados que você usa na conta são mantidos enquanto forem necessários para oferecer as funcionalidades. Ao receber um pedido de exclusão, avaliamos o que pode ser apagado ou anonimizado e o que precisa ser mantido por obrigação legal, segurança ou exercício de direitos. Cópias de segurança seguem os ciclos de retenção dos provedores. Informamos a justificativa de eventual retenção ao responder ao pedido.</p>

      <h2>Segurança e publicações</h2>
      <p>Usamos conexão protegida, separação de dados por conta, confirmação de e-mail e controles de acesso. A Gestão exige uma chave de acesso. Evite publicar placas, rostos, endereços, documentos e comprovantes com dados de outras pessoas. Outros usuários podem copiar o que você decidir compartilhar.</p>

      <h2>Seus direitos</h2>
      <p>Você pode pedir confirmação do tratamento e acesso aos dados, correção, portabilidade, informações sobre compartilhamento e sobre as consequências de negar consentimento, e revogar consentimento quando aplicável. Também pode pedir anonimização, bloqueio ou exclusão nas hipóteses da LGPD, opor-se a tratamento em desconformidade e solicitar revisão de decisões tomadas exclusivamente por tratamento automatizado que afetem seus interesses.</p>
      <p>Envie e acompanhe seu pedido em <a href="/privacidade/pedidos">Meus dados e privacidade</a>{controller ? <> ou escreva para <a href={"mailto:" + controller.email}>{controller.email}</a></> : null}. O atendimento é gratuito. Podemos pedir uma confirmação proporcional da identidade ou da sua representação antes de fornecer dados. Para confirmação e acesso simplificados, a LGPD prevê atendimento imediato. Para informações completas de acesso, o prazo legal é de até 15 dias a contar do pedido, observadas as regras aplicáveis. Você também pode peticionar à ANPD após procurar o responsável. <a href="https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados-1/direito-dos-titulares">Direitos do titular segundo a ANPD</a>.</p>

      <h2>Alterações neste aviso</h2>
      <p>Você pode consultar a versão atual nesta página. Se houver mudanças relevantes, o MyCar apresentará o aviso atualizado e pedirá uma nova confirmação de leitura quando necessário.</p>
    </article>
  </main>;
}

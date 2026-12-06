import { betaPrivacyEmail, legalVersions } from "@/lib/privacy";
import type { privacyController } from "@/lib/privacy-server";

type Controller = Awaited<ReturnType<typeof privacyController>>;

export function TermsContent({ controller }: { controller: Controller }) {
  return <>
  <h1>Termos de Uso</h1>
  <p className="legal-version">Versão {legalVersions(Boolean(controller)).terms}{!controller && " · Fase de testes"}</p>
  {controller ? <p>O MyCar é operado por {controller.name}{controller.cnpj && ` · CNPJ ${controller.cnpj}`}.</p>
    : <p>Estes Termos se aplicam à fase de testes do MyCar.</p>}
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
    : <p>Para falar sobre privacidade durante o teste, escreva para <a href={"mailto:" + betaPrivacyEmail}>{betaPrivacyEmail}</a> ou abra um <a href="/privacidade/pedidos">pedido no app</a>.</p>}
  </>;
}

export function PrivacyNoticeContent({ controller }: { controller: Controller }) {
  return <>
  <h1>Aviso de Privacidade</h1>
  <p className="legal-version">Versão {legalVersions(Boolean(controller)).notice}{!controller && " · Fase de testes"}</p>
  <p>O MyCar ajuda você a organizar veículos, peças e manutenções e a participar de uma comunidade automotiva. Este aviso explica quais dados usamos, para quê e como você pode exercer seus direitos.</p>

  <h2>Quem responde pelos dados</h2>
  {controller ? <p>{controller.name}{controller.cnpj && ` · CNPJ ${controller.cnpj}`}. O canal de privacidade atende em <a href={"mailto:" + controller.email}>{controller.email}</a>.</p>
    : <p>A identificação do responsável está pendente para o lançamento público. Durante o teste, escreva para <a href={"mailto:" + betaPrivacyEmail}>{betaPrivacyEmail}</a> ou registre um pedido em <a href="/privacidade/pedidos">Meus dados e privacidade</a>.</p>}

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
  </>;
}

export function agreementDocuments(controller: Controller) {
  return { terms: <TermsContent controller={controller} />, notice: <PrivacyNoticeContent controller={controller} /> };
}

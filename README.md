# MyCar Signature

**Gestão automotiva e comunidade em uma única plataforma.**

O MyCar Signature é um projeto brasileiro que reúne ferramentas para organizar a vida do veículo e conectar pessoas apaixonadas pelo universo automotivo.

[Acessar o MyCar](https://mycar-br.vercel.app/)

## Proposta

- Organizar veículos, peças, acessórios, manutenções e despesas.
- Acompanhar quilometragem, histórico, comprovantes e lembretes.
- Facilitar o compartilhamento da gestão de veículos.
- Conectar proprietários, lojas, oficinas, clubes e criadores de conteúdo.
- Oferecer uma experiência responsiva, com temas claro e escuro e suporte a PWA.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Aplicação web | Next.js, React e TypeScript |
| Banco de dados | PostgreSQL / Neon |
| Autenticação | Neon Auth e WebAuthn |
| Aplicativo web | Progressive Web App (PWA) |
| Notificações | Web Push |
| Hospedagem atual | Vercel |
| Gerenciamento de pacotes | pnpm |

## Evolução do projeto

O projeto está em desenvolvimento contínuo. A disponibilidade das funcionalidades depende da versão publicada e das validações de cada etapa.

- **Gestão automotiva:** evolução da garagem, histórico, despesas, abastecimento e compartilhamento de veículos.
- **Comunidade:** evolução dos perfis, páginas profissionais, publicações, seguidores, pesquisa e privacidade.
- **Mídia:** fotos de perfil e capa, publicações multimídia e moderação preventiva estão no planejamento de evolução.
- **Expansão futura:** aplicativos Android e iOS, infraestrutura portável e novas experiências de comunidade.

## Desenvolvimento

O repositório utiliza Node.js e pnpm. A configuração do ambiente exige credenciais próprias e autorizadas. Utilize exclusivamente recursos isolados de desenvolvimento e teste; nunca utilize credenciais ou dados de produção em testes locais.

Com as variáveis de ambiente de desenvolvimento devidamente configuradas:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

### Verificações técnicas

```bash
pnpm test
pnpm typecheck
pnpm build
```

Execute os comandos somente em ambiente devidamente isolado. A configuração e os scripts podem evoluir entre versões.

## Segurança e privacidade

O desenvolvimento prioriza autorização no servidor, proteção de dados pessoais, controle de acesso, moderação responsável e preservação das contas e dos dados legítimos durante atualizações.

Não publique credenciais, tokens, dados pessoais ou informações de infraestrutura sensíveis em issues ou pull requests.

## Estado do projeto

Em desenvolvimento ativo. Funcionalidades planejadas não representam garantia de disponibilidade na versão pública. A ativação de novos recursos depende de validações técnicas, de segurança e de privacidade.

---

**MyCar Signature — gestão automotiva e conexão com quem compartilha a mesma paixão.**

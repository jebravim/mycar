# MyCar Signature

**Gestão automotiva e comunidade em uma única plataforma.**  
*Vehicle management and automotive community in one platform.*

[![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Neon](https://img.shields.io/badge/Neon-00E599?logo=neon&logoColor=black)](https://neon.tech/)
[![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)](https://web.dev/learn/pwa/)
[![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com/)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Jos%C3%A9%20Eduardo-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/jos%C3%A9-eduardo-bravim-barbosa/)

[**Acessar aplicação / Live application**](https://mycar-br.vercel.app/) · [English version](#english)

## Sobre o projeto

O MyCar Signature é um projeto brasileiro de desenvolvimento full stack que reúne ferramentas para organizar a vida do veículo e conectar pessoas apaixonadas pelo universo automotivo.

O objetivo é transformar informações dispersas sobre manutenção, despesas e histórico em uma experiência integrada, responsiva e centrada no usuário.

## Funcionalidades e evolução

| Área | Escopo |
| --- | --- |
| Garagem digital | Veículos, peças, acessórios, quilometragem e histórico |
| Gestão financeira | Despesas, manutenção, comprovantes e evolução do controle de abastecimento |
| Lembretes | Organização de compromissos e notificações |
| Comunidade | Perfis, páginas profissionais, publicações, seguidores e pesquisa |
| Experiência | PWA, interface responsiva e temas claro e escuro |
| Privacidade | Controle de visibilidade e compartilhamento autorizado |

O projeto está em desenvolvimento contínuo. A tabela descreve o escopo do produto, não uma garantia de que todos os recursos estejam disponíveis na versão publicada.

## Arquitetura

Visão conceitual de alto nível:

```mermaid
flowchart TD
    U["Usuário / User"] --> W["Web / PWA"]
    W --> N["Next.js · React · TypeScript"]
    N --> A["Autenticação e autorização / Auth"]
    N --> B["Lógica de negócio / Business logic"]
    A --> P[("PostgreSQL · Neon")]
    B --> P
    B --> S["Web Push"]
```

## Competências técnicas demonstradas

- Desenvolvimento full stack com Next.js, React e TypeScript.
- Modelagem relacional, consultas PostgreSQL e migrations incrementais.
- Autenticação, autorização no servidor e controles de privacidade.
- Desenvolvimento PWA e interfaces responsivas.
- Testes automatizados, verificação de tipos e validação de builds.
- Evolução incremental, portabilidade e separação de ambientes.
- Documentação técnica e planejamento de produto.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Aplicação web | Next.js, React, TypeScript |
| Banco de dados | PostgreSQL / Neon |
| Autenticação | Neon Auth, WebAuthn |
| Aplicativo web | Progressive Web App |
| Notificações | Web Push |
| Hospedagem atual | Vercel |
| Ferramentas | Node.js, pnpm, Git |

## Roadmap

- Evolução da garagem compartilhada e das ferramentas automotivas.
- Ampliação da comunidade, dos perfis e dos controles de privacidade.
- Fotos de perfil e capa, publicações multimídia e moderação preventiva.
- Armazenamento eficiente e controle de custos.
- Infraestrutura portável e futuros aplicativos Android e iOS.

Recursos planejados dependem de implementação, testes e aprovação antes de sua disponibilização.

## Desenvolvimento

Utilize Node.js e pnpm, com credenciais próprias e recursos isolados de desenvolvimento. Nunca utilize dados ou credenciais de produção em testes locais.

Com o ambiente de desenvolvimento devidamente configurado:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Verificações técnicas:

```bash
pnpm test
pnpm typecheck
pnpm build
```

Execute esses comandos somente em ambiente isolado. Os scripts podem evoluir entre versões.

## Segurança e privacidade

O projeto prioriza proteção de dados, autorização no servidor, moderação responsável e preservação das contas e dos dados legítimos durante atualizações. Não publique segredos, tokens ou dados pessoais em issues ou pull requests.

## Contato profissional

**José Eduardo Bravim Barbosa**

- [LinkedIn](https://www.linkedin.com/in/jos%C3%A9-eduardo-bravim-barbosa/)
- [GitHub](https://github.com/jebravim)

---

## English

### Overview

MyCar Signature is a Brazilian full-stack project combining vehicle management tools with an automotive community. Its goal is to simplify vehicle ownership by bringing maintenance, expenses, records and social interaction into a unified, responsive experience.

### Product scope

- Digital garage, vehicle records, parts and maintenance history.
- Expense tracking, receipts, reminders and fuel management evolution.
- Personal profiles, professional pages, posts, followers and search.
- Privacy controls and authorized vehicle sharing.
- Responsive web experience, PWA support, light and dark themes.

The project is under active development. Feature availability depends on the deployed version and validation status.

### Engineering highlights

The project demonstrates full-stack development with Next.js, React and TypeScript, relational database design with PostgreSQL, incremental migrations, authentication and authorization, responsive PWA development, automated testing and technical documentation.

### Roadmap

Future work includes richer automotive management, profile and cover images, multimedia posts, preventive content moderation, cost-conscious object storage, portable infrastructure and native Android and iOS applications.

Planned capabilities are not represented as production-ready features.

### Development and quality

Use Node.js and pnpm with an isolated, authorized development environment. The setup and verification commands are listed in the Portuguese section above. Never use production credentials or user data for local testing.

### Professional contact

**José Eduardo Bravim Barbosa** — [LinkedIn](https://www.linkedin.com/in/jos%C3%A9-eduardo-bravim-barbosa/) · [GitHub](https://github.com/jebravim)

---

**MyCar Signature — gestão automotiva e conexão com quem compartilha a mesma paixão.**

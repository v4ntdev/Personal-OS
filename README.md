# Personal OS

Workspace pessoal **local-first** para organizar, executar e evoluir — inspirado em Notion, Obsidian e Linear, com identidade própria.

## O que está implementado

- **Dashboard**: visão do dia, captura rápida, métricas e gráfico interativo de tarefas, estudos ou despesas em períodos de 7, 30 e 90 dias.
- **Páginas / Editor**: páginas por área, blocos (texto, título, checklist, destaque, citação, código, divisor), autosave local.
- **Databases**: databases simples com propriedades e registros.
- **Tarefas**: inbox/hoje/abertas/concluídas, filtros, prioridade, prazo, projeto/área, edição rápida.
- **Áreas / Projetos / Metas / Hábitos**: CRUD local, arquivamento reversível, progresso por tarefas/manual e check-ins.
- **Calendário**: grade mensal, eventos e prazos de tarefas.
- **Finanças**: contas, categorias, lançamentos, saldo/entradas/saídas, visão por categoria.
- **Estudos**: matérias, metas semanais e sessões registradas.
- **Conhecimento**: busca local por páginas, tarefas, projetos e metas.
- **Inteligência adaptativa**: relatório semanal local determinístico, achados com evidência, recomendações aprováveis.
- **Assistente IA**: assistente opcional sob demanda. Pedidos de mudança são validados localmente antes de alterar dados; exclusões pedem confirmação.
- **Configurações**: backup/export/import JSON, reset local, preferências e tour demonstrativo.

## Stack

- React 19 + TypeScript strict + Vite 7
- Dexie + dexie-react-hooks (IndexedDB)
- Zustand (UI state)
- React Router (`HashRouter`, compatível com GitHub Pages)
- CSS próprio com tokens (dark/grafite/violeta)
- Vitest + fake-indexeddb + Testing Library

## Rodar localmente

```powershell
cd personal-os
npm.cmd install
npm.cmd run dev
```

Build de produção:

```powershell
npm.cmd run typecheck:all
npm.cmd run test
npm.cmd run build
npm.cmd run preview
```

## Deploy no GitHub Pages

O app usa `HashRouter` e base configurável por `VITE_BASE_PATH`.

- Base padr?o: `/Personal-OS/` (ou defina `VITE_BASE_PATH` para outro repo)
- Para outro repo: `VITE_BASE_PATH=/seu-repo/ npm.cmd run build`

Publique o conteúdo de `dist/` na branch `gh-pages`.

## Backup e privacidade

- Dados ficam no **IndexedDB do navegador**. Sem conta, sem backend obrigatório.
- Use **Configurações > Dados & backup** para exportar JSON regularmente.
- Storage de navegador pode ser limpo; backup é responsabilidade do usuário.
- O assistente de IA é opcional. Quando usado, envia apenas a mensagem e um resumo limitado do contexto necessário; nada é enviado antes de você pressionar Enviar. Credenciais e configuração interna do assistente não ficam no frontend.

## Limitações honestas

- **GitHub Pages é estático**: sem sync em background real, sem push com app fechado, sem segredos server-side no frontend.
- **IA opcional**: depende de um serviço externo configurado pelo mantenedor. Se indisponível, o restante do app continua funcionando localmente.
- **Sync multi-dispositivo**: não implementado.
- **Colaboração real-time / PWA offline completo / automações avançadas**: não implementados no MVP.
- **Sem login**: em dispositivos compartilhados, qualquer pessoa com acesso ao navegador pode ver os dados locais. Use backup/export com cuidado.

## Estrutura

```text
personal-os/
  src/
    core.ts             # utilitários, datas, dinheiro, IDs
    db.ts               # schema Dexie
    repo.ts             # CRUD/transações/settings/usage
    seed.ts             # dados iniciais e tour
    lib/                # inteligência, ações IA, relações
    modules/            # Dashboard, Pages, Tasks, etc.
    ui.tsx              # componentes base
    styles.css          # design system
  tests/                # Vitest
  workers/              # serviço de IA (deploy/configuração separada)
```

## Licença

Uso pessoal / projeto de portfólio. Adapte conforme necessário.

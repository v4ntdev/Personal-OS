# Atualização - áreas, gráficos e tour

## Alterações

- O assistente opcional funciona sob demanda e sem expor configurações internas ao usuário.
- Pedidos de mudança feitos à IA são validados localmente antes de alterar dados; exclusões pedem confirmação.
- Foi criada a área de gerenciamento de áreas, com criação, edição, arquivamento, restauração e exclusão.
- O gráfico do Dashboard alterna entre tarefas concluídas, minutos de estudo e despesas, com períodos de 7, 30 e 90 dias.
- O workspace inicial não recebe dados fictícios.
- O tour cria um conjunto demonstrativo temporário. Ao concluir, pular ou fechar e reabrir o app, o conjunto demonstrativo é removido e o estado anterior é restaurado.

## Validação desta entrega

- TypeScript da aplicação: aprovado (`npm run typecheck`).
- Testes Vitest: aprovados.
- Build Vite: aprovado.

/**
 * Endpoint interno do assistente.
 *
 * O valor é usado apenas pela camada de rede do app; nenhuma tela, legenda ou
 * link expõe o endereço do serviço. As credenciais dos provedores ficam
 * exclusivamente no servidor (Cloudflare Worker secrets) e nunca no bundle.
 *
 * Em um site estático o navegador precisa conhecer o endereço para chamar o
 * serviço: ele é inevitavelmente visível na aba Network do DevTools. O que este
 * projeto garante é que ele não é exibido na interface nem documentado para o
 * usuário final.
 */
export const AI_ENDPOINT =
  import.meta.env.VITE_AI_ENDPOINT?.trim() ||
  'https://personal-agent-dashboard-ai.kl-santdev.workers.dev/api/grok';

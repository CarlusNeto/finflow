// Configuração pública do FinFlow. Não coloque chaves secretas aqui.
// agentUrl: endereço da função ponte (Cloudflare Worker) que fala com o Claude.
// Exemplo: 'https://finflow-agent.SEU-USUARIO.workers.dev'
window.FC = window.FC || {};
FC.config = {
  agentUrl: 'https://finflow-agent.carlos-neto-966.workers.dev',
};

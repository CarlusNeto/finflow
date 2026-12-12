# Agente de IA do FinFlow: como colocar no ar

O site continua no GitHub Pages. O agente usa uma função pequena no Cloudflare Workers
que guarda a chave da API da Anthropic. A chave **nunca** vai para o site.

## Passo a passo

1. **Chave da API da Anthropic.** Crie em https://console.anthropic.com (menu *API Keys*).
   Defina um limite de gasto mensal em *Billing*.
2. **Conta no Cloudflare.** Crie uma conta gratuita em https://dash.cloudflare.com.
3. No terminal, dentro da pasta `finflow/worker`:

   ```powershell
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put ANTHROPIC_API_KEY
   ```

   O último comando pede a chave. Cole-a ali, no próprio terminal. Não a coloque em arquivos nem em conversas.
4. O `deploy` mostra o endereço, algo como `https://finflow-agent.SEU-USUARIO.workers.dev`.
5. Abra `finflow/js/config.js` e coloque esse endereço em `agentUrl`.
6. Publique o site:

   ```powershell
   cd ..
   git add -A
   git commit -m "feat: agente de IA"
   git push
   ```

## Controles de custo e segurança

- `ALLOWED_ORIGINS` (em `wrangler.toml`): só os sites listados podem usar o agente.
- `MODEL`: troque por `claude-haiku-5-5` para gastar menos.
- Limite de 20 perguntas por minuto por IP. Para um limite mais forte, crie uma regra de *Rate limiting* no painel do Cloudflare.
- O agente só **propõe** lançamentos; o app pede sua confirmação antes de gravar.
- Os seus dados continuam no navegador. Só vão para a IA os totais e lançamentos que cada pergunta consulta.

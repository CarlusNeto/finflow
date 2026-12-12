/** Chat do agente de IA: gaveta lateral, laço de ferramentas e confirmação de gravações. */
(function (FC) {
  'use strict';
  const U = FC.util, ST = FC.store;
  const { esc } = U;
  const CONSENT_KEY = 'finflow.agent.consent';
  const MAX_STEPS = 6;
  const MAX_HISTORY = 24;
  const TIMEOUT_MS = 60000;

  const SUGGESTIONS = {
    personal: ['Quanto gastei este mês e com o quê?', 'Estou dentro do orçamento?', 'Lance um café de R$ 12,50 hoje'],
    business: ['Como está o caixa nos próximos 90 dias?', 'Qual foi o lucro deste mês?', 'Quais contas vencem em breve?'],
  };

  let history = [];
  let busy = false;
  let els = null;

  const $ = (sel) => els.root.querySelector(sel);
  const configured = () => typeof FC.config === 'object' && /^https:\/\//.test(FC.config.agentUrl || '');
  const hasConsent = () => { try { return localStorage.getItem(CONSENT_KEY) === '1'; } catch (e) { return false; } };

  /** Texto seguro: escapa tudo e só então aplica negrito e listas. */
  function format(text) {
    const lines = esc(text).split('\n');
    let html = '', list = false;
    for (const line of lines) {
      const m = line.match(/^\s*[-*•]\s+(.*)$/);
      if (m) { if (!list) { html += '<ul>'; list = true; } html += `<li>${m[1]}</li>`; continue; }
      if (list) { html += '</ul>'; list = false; }
      if (line.trim()) html += `<p>${line}</p>`;
    }
    if (list) html += '</ul>';
    return html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }

  function scrollDown() { els.log.scrollTo({ top: els.log.scrollHeight, behavior: FC.fx.reduced() ? 'auto' : 'smooth' }); }

  function addBubble(role, text) {
    const el = document.createElement('div');
    el.className = `ag-msg ${role}`;
    el.innerHTML = role === 'user' ? `<p>${esc(text)}</p>` : format(text);
    els.log.append(el);
    scrollDown();
    return el;
  }

  function addStatus(text) {
    const el = document.createElement('div');
    el.className = 'ag-status';
    el.innerHTML = `<i></i><span>${esc(text)}…</span>`;
    els.log.append(el);
    scrollDown();
    return el;
  }

  function confirmAction(label) {
    return new Promise((resolve) => {
      const el = document.createElement('div');
      el.className = 'ag-confirm';
      el.innerHTML = `<b>Confirmar lançamento?</b><p>${esc(label)}</p><div><button type="button" class="btn small primary" data-ok>Confirmar</button><button type="button" class="btn small ghost" data-no>Cancelar</button></div>`;
      const done = (v) => { el.querySelectorAll('button').forEach((b) => { b.disabled = true; }); el.classList.add(v ? 'ok' : 'no'); el.querySelector('b').textContent = v ? 'Lançamento confirmado' : 'Lançamento cancelado'; resolve(v); };
      el.querySelector('[data-ok]').addEventListener('click', () => done(true));
      el.querySelector('[data-no]').addEventListener('click', () => done(false));
      els.log.append(el);
      scrollDown();
      el.querySelector('[data-ok]').focus();
    });
  }

  /** Mantém o histórico curto sem separar uma chamada de ferramenta do seu resultado. */
  function trimmed() {
    let start = Math.max(0, history.length - MAX_HISTORY);
    while (start < history.length && !(history[start].role === 'user' && typeof history[start].content === 'string')) start++;
    return start < history.length ? history.slice(start) : history.slice(-1);
  }

  async function callBridge() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(FC.config.agentUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: ST.get().mode, messages: trimmed() }),
        signal: ctl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'O agente não respondeu. Tente novamente.');
      return data;
    } catch (err) {
      if (err.name === 'AbortError') throw new Error('A resposta demorou demais. Tente novamente.');
      if (err instanceof TypeError) throw new Error('Não consegui falar com o agente. Verifique a conexão.');
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function ask(text) {
    history.push({ role: 'user', content: text });
    for (let step = 0; step < MAX_STEPS; step++) {
      const status = addStatus(step === 0 ? 'Pensando' : 'Analisando');
      let res;
      try { res = await callBridge(); } finally { status.remove(); }
      history.push({ role: 'assistant', content: res.content });
      const reply = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      if (reply) addBubble('assistant', reply);
      const uses = res.content.filter((b) => b.type === 'tool_use');
      if (!uses.length) return;
      const results = [];
      for (const use of uses) {
        const st = addStatus(FC.agentTools.LABELS[use.name] || 'Consultando dados');
        const out = await FC.agentTools.run(use.name, use.input, { confirm: confirmAction });
        st.remove();
        results.push({ type: 'tool_result', tool_use_id: use.id, content: JSON.stringify(out), is_error: Boolean(out && out.erro) });
      }
      history.push({ role: 'user', content: results });
    }
    addBubble('assistant', 'Parei por segurança depois de muitas etapas. Pode reformular a pergunta?');
  }

  async function submit(text) {
    const value = String(text || '').trim().slice(0, 1000);
    if (!value || busy) return;
    busy = true;
    els.form.classList.add('busy');
    els.input.value = '';
    $('.ag-sugs').hidden = true;
    addBubble('user', value);
    try {
      await ask(value);
    } catch (err) {
      history.pop();
      addBubble('error', err.message || 'Algo deu errado.');
    } finally {
      busy = false;
      els.form.classList.remove('busy');
      els.input.focus();
    }
  }

  function renderBody() {
    const body = $('.ag-body');
    if (!configured()) {
      body.innerHTML = `<div class="ag-empty">${U.icon('spark', 30)}<h3>Agente ainda não conectado</h3><p>Faltam publicar a função ponte e informar o endereço dela em <code>js/config.js</code>. O passo a passo está em <code>worker/LEIA-ME.md</code>.</p></div>`;
      els.form.hidden = true;
      return;
    }
    if (!hasConsent()) {
      body.innerHTML = `<div class="ag-empty">${U.icon('spark', 30)}<h3>Antes de começar</h3><p>Para responder, o assistente envia suas perguntas e os dados financeiros necessários (como totais e lançamentos consultados) a um serviço de IA, a Anthropic, por uma função segura. Nada é guardado nesse servidor, e o restante dos seus dados continua só no navegador.</p><button class="btn primary" type="button" data-consent>Entendi, continuar</button></div>`;
      els.form.hidden = true;
      body.querySelector('[data-consent]').addEventListener('click', () => { try { localStorage.setItem(CONSENT_KEY, '1'); } catch (e) { /* segue sem salvar */ } renderBody(); });
      return;
    }
    body.innerHTML = '<div class="ag-log" id="agLog" aria-live="polite"></div>';
    els.log = body.querySelector('#agLog');
    els.form.hidden = false;
    const sugs = $('.ag-sugs');
    sugs.innerHTML = SUGGESTIONS[ST.get().mode].map((s) => `<button type="button" class="chip">${esc(s)}</button>`).join('');
    sugs.hidden = false;
    addBubble('assistant', ST.get().mode === 'business' ? 'Olá! Posso analisar o caixa, o resultado e as contas da empresa. O que você quer saber?' : 'Olá! Posso analisar seus gastos, orçamento e metas. O que você quer saber?');
  }

  function setOpen(open) {
    els.root.classList.toggle('open', open);
    els.root.toggleAttribute('inert', !open);
    els.root.setAttribute('aria-hidden', String(!open));
    document.getElementById('agentBtn').setAttribute('aria-expanded', String(open));
    if (open) { renderIfNeeded(); setTimeout(() => (els.form.hidden ? els.root.querySelector('button') : els.input).focus(), 200); }
  }

  let renderedMode = '';
  function renderIfNeeded() {
    const mode = ST.get().mode;
    if (renderedMode === mode && els.log && els.log.isConnected) return;
    renderedMode = mode;
    history = [];
    renderBody();
  }

  function init() {
    const root = document.createElement('aside');
    root.id = 'agent';
    root.className = 'agent';
    root.setAttribute('aria-label', 'Assistente de IA');
    root.setAttribute('inert', '');
    root.innerHTML = `<header class="ag-h"><span class="ag-ic">${U.icon('spark', 20)}</span><div><h2>Assistente FinFlow</h2><p>Pergunte sobre seus números</p></div><button type="button" class="icon-btn" data-close-agent aria-label="Fechar assistente">${U.icon('plus', 18).replace('<svg', '<svg style="transform:rotate(45deg)"')}</button></header>
      <div class="ag-body"></div><div class="ag-sugs" hidden></div>
      <form class="ag-form" hidden><input name="q" maxlength="1000" placeholder="Pergunte algo ou peça um lançamento…" autocomplete="off" aria-label="Mensagem para o assistente"><button class="btn primary small" type="submit">Enviar</button></form>`;
    document.body.append(root);
    els = { root, form: root.querySelector('.ag-form'), input: root.querySelector('input'), log: null };
    els.form.addEventListener('submit', (e) => { e.preventDefault(); submit(els.input.value); });
    root.querySelector('.ag-sugs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) submit(b.textContent); });
    root.querySelector('[data-close-agent]').addEventListener('click', () => setOpen(false));
    document.getElementById('agentBtn').addEventListener('click', () => setOpen(!root.classList.contains('open')));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open') && !document.getElementById('dlg').open) setOpen(false); });
    // Ao trocar de modo, o assistente recomeça com o contexto do novo modo.
    ST.subscribe((s) => { if (root.classList.contains('open') && s.mode !== renderedMode && !busy) renderIfNeeded(); });
  }

  FC.agent = { init };
})(window.FC);

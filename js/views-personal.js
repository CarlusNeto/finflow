(function (FC) {
  'use strict';
  const U = FC.util, S = FC.sel, ST = FC.store, C = FC.charts, H = FC.vh;
  const { esc, money, pct, icon } = U;
  const { card, kpi, txItem, empty, legend, barRow } = H;
  const MODE = 'personal';

  const monthSpend = (state) => {
    const range = S.rangeFor('month');
    return state.tx.filter((t) => t.mode === MODE && t.type === 'out' && S.within(t, range));
  };

  function dueList(items, limit) {
    if (!items.length) return empty('Nada pendente por aqui.');
    const today = U.todayIso();
    return `<ul class="due-list">${items.slice(0, limit).map((t) => {
      const late = t.date < today;
      return `<li class="due"><div><b>${esc(t.desc)}</b><small>${late ? 'Venceu em ' : 'Vence em '}${U.fmtDate(t.date)}</small></div>
        <span class="amt ${t.type === 'in' ? 'in' : 'out'}">${money(t.amount)}</span>
        <button class="btn tiny" type="button" data-action="toggle" data-id="${esc(t.id)}">${t.type === 'in' ? 'Receber' : 'Pagar'}</button></li>`;
    }).join('')}</ul>`;
  }

  /* ---------- Painel ---------- */
  function dashboard(ctx) {
    const { state, range, period } = ctx;
    const sum = S.summary(state, MODE, range), prev = S.summary(state, MODE, ctx.prev);
    const bal = S.balances(state, MODE);
    const total = bal.reduce((a, b) => a + b.balance, 0);
    const six = S.monthly(state, MODE, 6);
    const cats = S.byCategory(sum.list.filter((t) => t.status === 'paid'), 'out');
    const spend = S.byCategory(monthSpend(state), 'out');
    const spentMap = Object.fromEntries(spend.map((s) => [s.category, s.value]));
    const budgets = Object.entries(state.budgets)
      .map(([c, limit]) => ({ c, limit, spent: spentMap[c] || 0 }))
      .filter((b) => b.limit > 0).sort((a, b) => b.spent / b.limit - a.spent / a.limit).slice(0, 4);
    const goals = state.goals.slice(0, 3);
    const recent = [...sum.list].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6);

    const hero = `<section class="card hero rise s8">
      <div><span class="eyebrow">Saldo total</span>
        <div class="hero-v" data-count="${total}" data-fmt="brl">${money(total)}</div>
        <p class="hero-n">em ${bal.length} contas · ${esc(H.PERIOD_NAME[period])}: ${sum.net >= 0 ? 'sobraram' : 'faltaram'} ${money(Math.abs(sum.net))}</p>
        <div class="chips">${bal.map((b) => `<span class="chip"><i class="cdot" style="--c:${b.balance < 0 ? 'var(--neg)' : 'var(--accent)'}"></i>${esc(b.name)}<b>${money(b.balance)}</b></span>`).join('')}</div></div>
      ${C.ring(sum.rate, { size: 138, stroke: 13, sub: 'economia', color: 'var(--accent)' })}</section>`;

    return `<div class="grid">
      ${hero}
      ${card('Próximas contas', dueList(S.upcoming(state, MODE, 'out', 4), 4), { cls: 's4', sub: 'A pagar' })}
      ${kpi({ label: 'Receitas', value: sum.income, delta: S.delta(sum.income, prev.income), tone: 'pos', ic: 'up', spark: C.spark(six.map((m) => m.income)), cls: 's4' })}
      ${kpi({ label: 'Despesas', value: sum.expense, delta: S.delta(sum.expense, prev.expense), invert: true, tone: 'neg', ic: 'down', spark: C.spark(six.map((m) => m.expense)), cls: 's4' })}
      ${kpi({ label: 'Sobra do período', value: sum.net, delta: S.delta(sum.net, prev.net), ic: 'wallet', spark: C.spark(six.map((m) => m.net)), cls: 's4' })}
      ${card('Receitas x despesas', '<div class="chart" data-chart="bars"></div>', { cls: 's8', sub: period === '12m' ? 'Últimos 12 meses' : 'Últimos 6 meses' })}
      ${card('Para onde foi o dinheiro', `<div data-chart="donut"></div>${legend(H.topN(cats, 5, MODE))}`, { cls: 's4', sub: H.PERIOD_NAME[period] })}
      ${card('Orçamento do mês', budgets.map((b, k) => `<div class="bud"><div class="bud-h"><i class="cdot" style="--c:${ST.colorOf(b.c, MODE)}"></i><b>${esc(b.c)}</b><small>${money(b.spent)} de ${money(b.limit)}</small></div>${barRow(b.spent / b.limit, b.spent > b.limit ? 'var(--neg)' : b.spent > b.limit * 0.8 ? 'var(--warn)' : 'var(--pos)', k * 60)}</div>`).join(''), { cls: 's4', action: '<a class="chip" href="#/orcamento">Ver tudo</a>' })}
      ${card('Metas', `<div class="stack">${goals.map((g, k) => { const p = Math.min(100, (g.saved / g.target) * 100); return `<div><div class="bud-h"><b>${esc(g.name)}</b><small>${pct(p, 0)}</small></div>${barRow(p / 100, 'var(--accent)', k * 60)}</div>`; }).join('')}</div>`, { cls: 's4', action: '<a class="chip" href="#/metas">Ver tudo</a>' })}
      ${card('Últimos lançamentos', recent.length ? `<ul class="tx-list">${recent.map((t) => txItem(t, MODE)).join('')}</ul>` : empty('Sem lançamentos neste período.'), { cls: 's4', action: '<a class="chip" href="#/lancamentos">Ver tudo</a>' })}
    </div>`;
  }

  function mountDashboard(root, ctx) {
    const { state, range, period } = ctx;
    const n = period === '12m' ? 12 : 6;
    C.bars(root.querySelector('[data-chart=bars]'), S.monthly(state, MODE, n));
    const cats = S.byCategory(S.summary(state, MODE, range).list.filter((t) => t.status === 'paid'), 'out');
    C.donut(root.querySelector('[data-chart=donut]'), H.topN(cats, 5, MODE), { centerLabel: 'Gastos' });
  }

  /* ---------- Orçamento ---------- */
  function orcamento(ctx) {
    const { state } = ctx;
    const spentMap = Object.fromEntries(S.byCategory(monthSpend(state), 'out').map((s) => [s.category, s.value]));
    const rows = ST.CATEGORIES[MODE].out.map((c) => ({ c, limit: state.budgets[c] || 0, spent: spentMap[c] || 0 }));
    const totalLimit = rows.reduce((a, r) => a + r.limit, 0), totalSpent = rows.reduce((a, r) => a + r.spent, 0);
    const now = new Date();
    const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
    const left = totalLimit - totalSpent;
    const used = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
    const insight = left >= 0
      ? `Você ainda pode gastar <b>${money(left)}</b> este mês — cerca de <b>${money(left / daysLeft)}</b> por dia nos próximos ${daysLeft} dias.`
      : `Você estourou o orçamento em <b>${money(-left)}</b>. Vale revisar as categorias em vermelho.`;
    const list = rows.map((r, k) => {
      const ratio = r.limit > 0 ? r.spent / r.limit : r.spent > 0 ? 1 : 0;
      const color = ratio > 1 ? 'var(--neg)' : ratio > 0.8 ? 'var(--warn)' : 'var(--pos)';
      return `<div class="bud"><div class="bud-h"><i class="cdot" style="--c:${ST.colorOf(r.c, MODE)}"></i><b>${esc(r.c)}</b>
        <small>${money(r.spent)} de</small><input class="mini" type="number" min="0" step="50" value="${r.limit}" data-budget="${esc(r.c)}" aria-label="Limite mensal de ${esc(r.c)}"></div>
        ${barRow(ratio, color, k * 50)}<small>${pct(ratio * 100, 0)} usado · ${r.limit - r.spent >= 0 ? 'restam ' + money(r.limit - r.spent) : 'excedeu ' + money(r.spent - r.limit)}</small></div>`;
    }).join('');
    return `<div class="grid">
      ${card('Visão do mês', `<div style="display:grid;justify-items:center;gap:16px">${C.ring(used, { size: 150, stroke: 14, label: pct(used, 0), sub: 'usado', color: used > 100 ? 'var(--neg)' : used > 80 ? 'var(--warn)' : 'var(--accent)' })}
        <div style="text-align:center"><div class="big-num">${money(totalSpent)}</div><p class="muted">de ${money(totalLimit)} planejados</p></div>
        <p class="insight">${insight}</p></div>`, { cls: 's4' })}
      ${card('Limites por categoria', list, { cls: 's8', sub: 'Edite o limite direto no campo — ele é salvo automaticamente' })}
    </div>`;
  }

  /* ---------- Metas ---------- */
  function metas(ctx) {
    const today = U.todayIso();
    const cards = ctx.state.goals.map((g) => {
      const p = Math.min(100, (g.saved / g.target) * 100);
      const months = Math.max(1, Math.ceil(U.daysBetween(today, g.deadline) / 30));
      const need = Math.max(0, g.target - g.saved) / months;
      const done = g.saved >= g.target;
      return `<article class="card goal rise s4">${C.ring(p, { size: 130, stroke: 12, color: done ? 'var(--pos)' : 'var(--accent)' })}
        <div><h3>${esc(g.name)}</h3><p>${money(g.saved)} de ${money(g.target)}</p></div>
        <p>${done ? 'Meta alcançada!' : `Prazo ${U.fmtDate(g.deadline)} · guarde ${money(need)}/mês`}</p>
        <button class="btn small" type="button" data-action="contribute" data-id="${esc(g.id)}">${icon('plus', 16)}Aportar</button></article>`;
    }).join('');
    const add = `<button class="card rise s4" type="button" data-action="new-goal" style="display:grid;place-content:center;gap:10px;justify-items:center;min-height:250px;color:var(--muted);border-style:dashed;cursor:pointer">${icon('plus', 28)}<b>Nova meta</b></button>`;
    return `<div class="grid">${cards}${add}</div>`;
  }

  /* ---------- Contas ---------- */
  function contas(ctx) {
    const { state } = ctx;
    const bal = S.balances(state, MODE);
    const pos = bal.reduce((a, b) => a + Math.max(0, b.balance), 0) || 1;
    const accts = bal.map((b, k) => `<article class="card acct rise s4"><div class="acct-top"><span class="kpi-ic">${icon(k === 2 ? 'receipt' : 'wallet', 18)}</span><b>${esc(b.name)}</b></div>
      <div class="big" data-count="${b.balance}" data-fmt="brl">${money(b.balance)}</div>
      ${barRow(Math.max(0, b.balance) / pos, k === 2 ? 'var(--neg)' : 'var(--accent)', k * 80)}
      <small class="muted">${k === 2 ? 'Saldo negativo representa a fatura em aberto' : pct((Math.max(0, b.balance) / pos) * 100, 0) + ' do seu patrimônio em contas'}</small></article>`).join('');
    return `<div class="grid">${accts}
      ${card('Contas a pagar', dueList(S.upcoming(state, MODE, 'out', 12), 12), { cls: 's6', sub: 'Marque como pago para atualizar seu saldo' })}
      ${card('A receber', dueList(S.upcoming(state, MODE, 'in', 12), 12), { cls: 's6' })}</div>`;
  }

  const V = FC.views[MODE];
  V.dashboard = { title: 'Seu painel', sub: 'Como estão suas finanças agora', render: dashboard, mount: mountDashboard };
  V.orcamento = { title: 'Orçamento', sub: 'Quanto você planejou gastar em cada categoria este mês', render: orcamento };
  V.metas = { title: 'Metas', sub: 'Sonhos com valor, prazo e plano', render: metas };
  V.contas = { title: 'Contas', sub: 'Saldos, contas a pagar e a receber', render: contas };
})(window.FC);

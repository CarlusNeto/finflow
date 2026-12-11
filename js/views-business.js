(function (FC) {
  'use strict';
  const U = FC.util, S = FC.sel, ST = FC.store, C = FC.charts, H = FC.vh;
  const { esc, money, pct, icon } = U;
  const { card, kpi, txItem, empty, legend, barRow } = H;
  const MODE = 'business';

  /* ---------- Painel executivo ---------- */
  function dashboard(ctx) {
    const { state, range, period } = ctx;
    const sum = S.summary(state, MODE, range), prev = S.summary(state, MODE, ctx.prev);
    const six = S.monthly(state, MODE, 6);
    const cash = S.totalBalance(state, MODE);
    const margin = sum.income > 0 ? (sum.net / sum.income) * 100 : 0;
    const paid = sum.list.filter((t) => t.status === 'paid');
    const cats = S.byCategory(paid, 'out');
    const clients = S.byParty(paid, 'in').slice(0, 5);
    const maxClient = clients[0] ? clients[0].value : 1;
    const recent = [...sum.list].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 6);

    const today = U.todayIso();
    const pend = S.ofMode(state, MODE).filter((t) => t.status === 'pending');
    const receivable = S.total(pend.filter((t) => t.type === 'in')), payable = S.total(pend.filter((t) => t.type === 'out'));
    const lateIn = pend.filter((t) => t.type === 'in' && t.date < today), lateOut = pend.filter((t) => t.type === 'out' && t.date < today);
    const flow = receivable + payable || 1;

    return `<div class="grid">
      ${kpi({ label: 'Caixa disponível', value: cash, ic: 'wallet', biz: true, note: 'Soma de todas as contas', spark: C.spark(S.balanceSeries(state, MODE, 6, 0).map((p) => p.value)) })}
      ${kpi({ label: 'Receita', value: sum.income, delta: S.delta(sum.income, prev.income), ic: 'up', tone: 'pos', biz: true, spark: C.spark(six.map((m) => m.income)) })}
      ${kpi({ label: 'Despesas', value: sum.expense, delta: S.delta(sum.expense, prev.expense), invert: true, ic: 'down', tone: 'neg', biz: true, spark: C.spark(six.map((m) => m.expense)) })}
      ${kpi({ label: 'Lucro líquido', value: sum.net, delta: S.delta(sum.net, prev.net), ic: 'trend', biz: true, note: `Margem de ${pct(margin)}` })}
      ${card('Saldo de caixa', '<div class="chart" data-chart="cash"></div>', { cls: 's8', sub: 'Realizado até hoje · tracejado = projeção com contas a pagar e a receber' })}
      ${card('A receber x a pagar', `<div class="stack">
        <div class="split-bar" aria-hidden="true"><i style="width:${(receivable / flow) * 100}%;background:var(--pos)"></i><i style="width:${(payable / flow) * 100}%;background:var(--neg)"></i></div>
        <div class="bud-h"><i class="cdot" style="--c:var(--pos)"></i><b>A receber</b><span class="amt in">${money(receivable)}</span></div>
        <small class="muted">${lateIn.length ? lateIn.length + ' título(s) vencido(s)' : 'Nenhum título vencido'}</small>
        <div class="bud-h"><i class="cdot" style="--c:var(--neg)"></i><b>A pagar</b><span class="amt out">${money(payable)}</span></div>
        <small class="muted">${lateOut.length ? lateOut.length + ' conta(s) vencida(s)' : 'Nenhuma conta vencida'}</small>
        <a class="btn small" href="#/fluxo">${icon('trend', 16)}Ver fluxo de caixa</a></div>`, { cls: 's4' })}
      ${card('Receita x despesa', '<div class="chart" data-chart="bars"></div>', { cls: 's7', sub: period === '12m' ? 'Últimos 12 meses' : 'Últimos 6 meses' })}
      ${card('Onde a empresa gasta', `<div data-chart="donut"></div>${legend(H.topN(cats, 5, MODE))}`, { cls: 's5', sub: H.PERIOD_NAME[period] })}
      ${card('Principais clientes', clients.length ? `<div class="stack">${clients.map((c, k) => `<div><div class="bud-h"><b>${esc(c.party)}</b><span>${money(c.value)}</span></div>${barRow(c.value / maxClient, 'var(--accent)', k * 60)}</div>`).join('')}</div>` : empty('Sem vendas efetivadas no período.'), { cls: 's5' })}
      ${card('Últimos lançamentos', recent.length ? `<ul class="tx-list">${recent.map((t) => txItem(t, MODE)).join('')}</ul>` : empty('Sem lançamentos neste período.'), { cls: 's7', action: '<a class="chip" href="#/lancamentos">Ver tudo</a>' })}
    </div>`;
  }

  function mountDashboard(root, ctx) {
    const { state, range, period } = ctx;
    C.area(root.querySelector('[data-chart=cash]'), S.balanceSeries(state, MODE, 6, 3), { label: 'Saldo de caixa por mês' });
    C.bars(root.querySelector('[data-chart=bars]'), S.monthly(state, MODE, period === '12m' ? 12 : 6));
    const cats = S.byCategory(S.summary(state, MODE, range).list.filter((t) => t.status === 'paid'), 'out');
    C.donut(root.querySelector('[data-chart=donut]'), H.topN(cats, 5, MODE), { centerLabel: 'Despesas' });
  }

  /* ---------- Fluxo de caixa (projeção de 13 semanas) ---------- */
  function fluxo(ctx) {
    const p = S.projection(ctx.state, MODE, 13);
    const low = p.points.reduce((a, b) => (b.value < a.value ? b : a));
    const rows = p.buckets.map((b, i) => `<tr class="row-in"><td>Semana ${i + 1}<div class="sub">${U.fmtShort(b.from)} a ${U.fmtShort(b.to)}</div></td>
      <td class="num in">${b.inflow ? '+' + money(b.inflow) : '—'}</td><td class="num out">${b.outflow ? '−' + money(b.outflow) : '—'}</td><td class="num">${money(b.balance)}</td></tr>`).join('');
    return `<div class="grid">
      ${kpi({ label: 'Caixa hoje', value: p.start, ic: 'wallet', biz: true })}
      ${kpi({ label: 'Entradas previstas', value: p.inflow, ic: 'up', tone: 'pos', biz: true, note: 'Próximas 13 semanas' })}
      ${kpi({ label: 'Saídas previstas', value: p.outflow, ic: 'down', tone: 'neg', biz: true, note: 'Próximas 13 semanas' })}
      ${kpi({ label: 'Caixa em 90 dias', value: p.end, ic: 'trend', biz: true, note: p.end >= p.start ? 'Caixa em crescimento' : 'Caixa em queda — atenção' })}
      ${card('Projeção semanal', '<div class="chart" data-chart="proj"></div>', { cls: 's12', sub: `Menor saldo previsto: ${money(low.value)} (${low.label})` })}
      ${card('Semana a semana', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Período</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo projetado</th></tr></thead><tbody>${rows}</tbody></table></div>`, { cls: 's12', sub: 'Baseado nos lançamentos pendentes. Vencidos entram na primeira semana.' })}
    </div>`;
  }
  const mountFluxo = (root, ctx) => C.area(root.querySelector('[data-chart=proj]'), S.projection(ctx.state, MODE, 13).points, { label: 'Projeção do saldo de caixa', h: 280 });

  /* ---------- DRE simplificado ---------- */
  function dre(ctx) {
    const months = S.monthly(ctx.state, MODE, 6, { pending: true });
    const keys = months.map((m) => m.key);
    const list = S.ofMode(ctx.state, MODE);
    const sumBy = (key, pred) => S.total(list.filter((t) => t.date.startsWith(key) && pred(t)));
    const gross = keys.map((k) => sumBy(k, (t) => t.type === 'in'));
    const tax = keys.map((k) => sumBy(k, (t) => t.type === 'out' && t.category === 'Impostos'));
    const opCats = ST.CATEGORIES[MODE].out.filter((c) => c !== 'Impostos');
    const opRows = opCats.map((c) => ({ c, v: keys.map((k) => sumBy(k, (t) => t.type === 'out' && t.category === c)) }));
    const net = (i) => gross[i] - tax[i] - opRows.reduce((a, r) => a + r.v[i], 0);
    const sumArr = (arr) => arr.reduce((a, b) => a + b, 0);
    const line = (label, vals, cls = '', neg = false) => `<tr class="${cls}"><td>${esc(label)}</td>${vals.map((v) => `<td class="num ${neg && v ? 'out' : ''}">${v ? (neg ? '−' : '') + money(Math.abs(v)) : '—'}</td>`).join('')}<td class="num">${money(sumArr(vals) * (neg ? -1 : 1))}</td></tr>`;
    const netVals = keys.map((_, i) => net(i));
    const liquid = keys.map((_, i) => gross[i] - tax[i]);
    const margin = keys.map((_, i) => (gross[i] > 0 ? (net(i) / gross[i]) * 100 : 0));
    const totalMargin = sumArr(gross) > 0 ? (sumArr(netVals) / sumArr(gross)) * 100 : 0;
    const head = `<tr><th>Demonstração</th>${months.map((m) => `<th class="num">${esc(m.label)}/${m.key.slice(2, 4)}</th>`).join('')}<th class="num">Total</th></tr>`;
    const body = [
      line('Receita bruta', gross, 'strong'),
      line('(−) Impostos sobre vendas', tax, 'indent', true),
      line('(=) Receita líquida', liquid, 'strong'),
      ...opRows.map((r) => line('(−) ' + r.c, r.v, 'indent', true)),
      line('(=) Resultado líquido', netVals, 'strong'),
      `<tr class="indent"><td>Margem líquida</td>${margin.map((v) => `<td class="num">${pct(v)}</td>`).join('')}<td class="num">${pct(totalMargin)}</td></tr>`,
    ].join('');
    return `<div class="grid">${card('DRE simplificado', `<div class="tbl-wrap"><table class="tbl"><thead>${head}</thead><tbody>${body}</tbody></table></div>`, { cls: 's12', sub: 'Regime de competência: considera lançamentos efetivados e pendentes do mês. Não substitui a contabilidade oficial.' })}</div>`;
  }

  /* ---------- Impostos e notas ---------- */
  function impostos(ctx) {
    const { state, range, period } = ctx;
    const month = S.rangeFor('month');
    const monthTx = S.ofMode(state, MODE).filter((t) => S.within(t, month));
    const gross = S.total(monthTx.filter((t) => t.type === 'in'));
    const estimate = (gross * state.taxRate) / 100;
    const paidTax = S.total(monthTx.filter((t) => t.type === 'out' && t.category === 'Impostos' && t.status === 'paid'));
    const due = Math.max(0, estimate - paidTax);
    const now = new Date();
    const dueDate = new Date(now.getFullYear(), now.getDate() > 20 ? now.getMonth() + 1 : now.getMonth(), 20);
    const daysLeft = U.daysBetween(U.todayIso(), U.iso(dueDate));
    const notes = S.ofMode(state, MODE).filter((t) => t.type === 'in' && t.nf && S.within(t, range)).sort((a, b) => (a.date < b.date ? 1 : -1));
    const sumBy = (pred) => S.total(notes.filter(pred));
    const rows = notes.slice(0, 40).map((t) => `<tr class="row-in"><td><b>#${esc(t.nf)}</b></td><td>${esc(t.party) || '—'}<div class="sub">${esc(t.desc)}</div></td><td class="muted">${U.fmtDate(t.date)}</td><td class="num">${money(t.amount)}</td><td>${H.statusChip(t)}</td></tr>`).join('');
    return `<div class="grid">
      ${card('Imposto estimado do mês', `<div class="stack">
        <div><span class="eyebrow">A recolher</span><div class="big-num" data-count="${due}" data-fmt="brl">${money(due)}</div></div>
        <label class="fld"><span>Alíquota efetiva (%)</span><input class="mini" style="width:100%;height:44px;text-align:left" type="number" min="0" max="100" step="0.1" value="${state.taxRate}" data-taxrate aria-label="Alíquota efetiva em porcentagem"></label>
        <div class="bud-h"><b>Faturamento do mês</b><span>${money(gross)}</span></div>
        <div class="bud-h"><b>Imposto estimado</b><span>${money(estimate)}</span></div>
        <div class="bud-h"><b>Já pago</b><span class="amt in">${money(paidTax)}</span></div>
        <p class="insight">Próximo vencimento: <b>${U.fmtDate(U.iso(dueDate))}</b> ${daysLeft === 0 ? '(hoje)' : `(em ${daysLeft} dias)`}.<br><small class="muted">Estimativa simplificada. Confirme valores e regime com seu contador.</small></p></div>`, { cls: 's4' })}
      ${card('Notas fiscais', `<div class="chips" style="margin:0 0 14px"><span class="chip">Emitidas <b>${money(sumBy(() => true))}</b></span><span class="chip paid">Recebidas <b>${money(sumBy((t) => t.status === 'paid'))}</b></span><span class="chip pending">A receber <b>${money(sumBy((t) => t.status === 'pending'))}</b></span></div>
        ${notes.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>NF</th><th>Cliente</th><th>Emissão</th><th class="num">Valor</th><th>Situação</th></tr></thead><tbody>${rows}</tbody></table></div>` : empty('Nenhuma nota fiscal no período.')}`,
        { cls: 's8', sub: H.PERIOD_NAME[period], action: `<button class="btn small" type="button" data-action="new-nf">${icon('plus', 16)}Nova nota</button>` })}
    </div>`;
  }

  const V = FC.views[MODE];
  V.dashboard = { title: 'Painel executivo', sub: 'Caixa, resultado e compromissos da empresa', render: dashboard, mount: mountDashboard };
  V.fluxo = { title: 'Fluxo de caixa', sub: 'Projeção das próximas 13 semanas', render: fluxo, mount: mountFluxo };
  V.dre = { title: 'DRE', sub: 'Resultado mês a mês', render: dre };
  V.impostos = { title: 'Impostos e notas', sub: 'Estimativa de tributos e notas fiscais emitidas', render: impostos };
})(window.FC);

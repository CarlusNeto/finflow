(function (FC) {
  'use strict';
  const U = FC.util, S = FC.sel, ST = FC.store;
  const { esc, money, pct, icon } = U;

  const PERIOD_NAME = { month: 'este mês', '3m': 'últimos 3 meses', '12m': 'últimos 12 meses' };

  /* ---------- helpers de marcação (todo texto dinâmico passa por esc) ---------- */
  function card(title, body, { cls = '', action = '', sub = '' } = {}) {
    const head = title || action
      ? `<header class="card-h"><div><h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${action}</header>` : '';
    return `<section class="card rise ${cls}">${head}${body}</section>`;
  }

  function deltaChip(delta, invert = false) {
    if (delta == null || !Number.isFinite(delta)) return '';
    const good = (delta >= 0) !== invert;
    return `<span class="delta ${good ? 'good' : 'bad'}">${icon(delta >= 0 ? 'up' : 'down', 12)}${pct(Math.abs(delta), 1)}</span>`;
  }

  function fmtValue(v, kind) {
    return kind === 'pct' ? pct(v) : kind === 'int' ? String(Math.round(v)) : money(v);
  }

  function kpi({ label, value, fmt = 'brl', delta = null, invert = false, spark = '', tone = '', ic = 'trend', note = '', biz = false, cls = 's3' }) {
    return `<article class="card kpi rise ${cls} ${tone} ${biz ? 'biz' : ''}">
      <div class="kpi-top"><span class="kpi-ic">${icon(ic, 18)}</span><span class="kpi-l">${esc(label)}</span>${deltaChip(delta, invert)}</div>
      <div class="kpi-v" data-count="${value}" data-fmt="${fmt}">${fmtValue(value, fmt)}</div>
      ${note ? `<p class="kpi-n">${esc(note)}</p>` : ''}${spark ? `<div class="kpi-s">${spark}</div>` : ''}</article>`;
  }

  function txItem(t, mode) {
    const inc = t.type === 'in';
    return `<li class="tx"><span class="tx-ic" style="--c:${ST.colorOf(t.category, mode)}">${icon(inc ? 'up' : 'down', 16)}</span>
      <div class="tx-m"><b>${esc(t.desc)}</b><small>${esc(t.category)} · ${U.fmtDate(t.date)}${t.status === 'pending' ? ' · pendente' : ''}</small></div>
      <span class="amt ${inc ? 'in' : 'out'}">${inc ? '+' : '−'}${money(t.amount)}</span></li>`;
  }

  const empty = (msg) => `<div class="empty">${icon('spark', 26)}<p>${esc(msg)}</p></div>`;

  function topN(items, n, mode) {
    const head = items.slice(0, n).map((i) => ({ label: i.category, value: i.value, color: ST.colorOf(i.category, mode) }));
    const rest = items.slice(n).reduce((a, i) => a + i.value, 0);
    if (rest > 0) head.push({ label: 'Demais', value: rest, color: '#94a3b8' });
    return head;
  }

  function legend(items) {
    const total = items.reduce((a, i) => a + i.value, 0) || 1;
    return `<ul class="legend">${items.map((i) => `<li><i class="cdot" style="--c:${esc(i.color)}"></i><span>${esc(i.label)}</span><b>${money(i.value)}</b><em>${pct((i.value / total) * 100, 0)}</em></li>`).join('')}</ul>`;
  }

  const barRow = (ratio, color, d = 0) => `<div class="bar-t"><i style="--w:${Math.min(1, Math.max(0, ratio))};--c:${color};--d:${d}ms"></i></div>`;

  function statusChip(t) {
    const late = t.status === 'pending' && t.date < U.todayIso();
    const label = t.status === 'paid' ? (t.type === 'in' ? 'Recebido' : 'Pago') : late ? 'Vencido' : 'Pendente';
    const cls = t.status === 'paid' ? 'paid' : late ? 'late' : 'pending';
    return `<button type="button" class="chip ${cls}" data-action="toggle" data-id="${esc(t.id)}" title="Alternar situação">${label}</button>`;
  }

  /* ---------- Lançamentos ---------- */
  const F = { mode: '', q: '', type: 'all', status: 'all', cat: 'all', limit: 60 };
  let lastCtx = null;

  function filtered(ctx) {
    const q = F.q.trim().toLowerCase();
    return ctx.state.tx
      .filter((t) => t.mode === ctx.mode && S.within(t, ctx.range)
        && (F.type === 'all' || t.type === F.type)
        && (F.status === 'all' || t.status === F.status)
        && (F.cat === 'all' || t.category === F.cat)
        && (!q || `${t.desc} ${t.category} ${t.party} ${t.nf}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }

  function rowHtml(t, mode) {
    const biz = mode === 'business';
    const inc = t.type === 'in';
    return `<tr class="row-in">
      <td class="muted">${U.fmtDate(t.date)}</td>
      <td><b>${esc(t.desc)}</b><div class="sub"><i class="cdot" style="--c:${ST.colorOf(t.category, mode)}"></i>${esc(t.category)}</div></td>
      ${biz ? `<td>${esc(t.party) || '—'}</td><td>${t.nf ? '#' + esc(t.nf) : '—'}</td>` : `<td>${esc(t.account)}</td>`}
      <td class="num ${inc ? 'in' : 'out'}">${inc ? '+' : '−'}${money(t.amount)}</td>
      <td>${statusChip(t)}</td>
      <td><button type="button" class="icon-btn danger" data-action="delete" data-id="${esc(t.id)}" aria-label="Excluir ${esc(t.desc)}">${icon('trash', 17)}</button></td></tr>`;
  }

  function refreshRows() {
    const body = document.getElementById('txBody');
    if (!body || !lastCtx) return;
    const list = filtered(lastCtx);
    const shown = list.slice(0, F.limit);
    body.innerHTML = shown.map((t) => rowHtml(t, lastCtx.mode)).join('')
      || `<tr><td colspan="7">${empty('Nenhum lançamento encontrado neste filtro.')}</td></tr>`;
    const inc = S.total(list.filter((t) => t.type === 'in')), out = S.total(list.filter((t) => t.type === 'out'));
    document.getElementById('txCount').textContent = `${list.length} lançamento(s) · receitas ${money(inc)} · despesas ${money(out)}`;
    document.getElementById('txMore').hidden = list.length <= F.limit;
  }

  function lancamentos(ctx) {
    if (F.mode !== ctx.mode) Object.assign(F, { mode: ctx.mode, q: '', type: 'all', status: 'all', cat: 'all', limit: 60 });
    const biz = ctx.mode === 'business';
    const cats = [...new Set([...ST.CATEGORIES[ctx.mode].in, ...ST.CATEGORIES[ctx.mode].out])];
    const sel = (v, cur) => (v === cur ? 'selected' : '');
    return `<div class="filters rise">
        <label class="search"><span class="sr-only">Buscar</span>${icon('search', 18)}<input id="fQ" type="search" placeholder="Buscar por descrição, categoria${biz ? ', cliente ou NF' : ''}" value="${esc(F.q)}"></label>
        <select id="fType" aria-label="Tipo"><option value="all">Receitas e despesas</option><option value="in" ${sel('in', F.type)}>Só receitas</option><option value="out" ${sel('out', F.type)}>Só despesas</option></select>
        <select id="fStatus" aria-label="Situação"><option value="all">Toda situação</option><option value="paid" ${sel('paid', F.status)}>Efetivados</option><option value="pending" ${sel('pending', F.status)}>Pendentes</option></select>
        <select id="fCat" aria-label="Categoria"><option value="all">Todas as categorias</option>${cats.map((c) => `<option ${sel(c, F.cat)}>${esc(c)}</option>`).join('')}</select>
      </div>
      ${card('', `<p class="muted" id="txCount" style="margin-bottom:10px"></p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Descrição</th>${biz ? '<th>Cliente / fornecedor</th><th>NF</th>' : '<th>Conta</th>'}<th class="num">Valor</th><th>Situação</th><th></th></tr></thead><tbody id="txBody"></tbody></table></div>
        <div style="text-align:center;margin-top:14px"><button class="btn small" id="txMore" type="button" data-action="more" hidden>Mostrar mais</button></div>`)}`;
  }

  function mountLancamentos(root, ctx) {
    lastCtx = ctx;
    const bind = (id, key, ev) => root.querySelector(id).addEventListener(ev, (e) => { F[key] = e.target.value; F.limit = 60; refreshRows(); });
    bind('#fQ', 'q', 'input'); bind('#fType', 'type', 'change'); bind('#fStatus', 'status', 'change'); bind('#fCat', 'cat', 'change');
    refreshRows();
  }

  function loadMore() { F.limit += 60; refreshRows(); }

  /* ---------- Relatórios ---------- */
  function csvCell(v) {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita injeção de fórmula em planilhas
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportCsv(ctx) {
    const list = S.ofMode(ctx.state, ctx.mode).filter((t) => S.within(t, ctx.range)).sort((a, b) => (a.date < b.date ? -1 : 1));
    const head = ['Data', 'Tipo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Situação', 'Cliente/Fornecedor', 'NF'];
    const rows = list.map((t) => [U.fmtDate(t.date), t.type === 'in' ? 'Receita' : 'Despesa', t.desc, t.category, t.account, t.amount.toFixed(2).replace('.', ','), t.status === 'paid' ? 'Efetivado' : 'Pendente', t.party, t.nf]);
    const csv = '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `finflow-${ctx.mode}-${ctx.range.from}_${ctx.range.to}.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    FC.ui.toast(`${list.length} lançamentos exportados`);
  }

  function catTable(items, mode, tone) {
    const total = items.reduce((a, i) => a + i.value, 0) || 1;
    if (!items.length) return empty('Sem movimentação no período.');
    return `<div class="stack">${items.map((i, k) => `<div><div class="bud-h"><i class="cdot" style="--c:${ST.colorOf(i.category, mode)}"></i><b>${esc(i.category)}</b><span class="${tone}">${money(i.value)}</span><span class="muted" style="width:46px;text-align:right">${pct((i.value / total) * 100, 0)}</span></div>${barRow(i.value / total, ST.colorOf(i.category, mode), k * 50)}</div>`).join('')}</div>`;
  }

  function relatorios(ctx) {
    const { state, mode, range, period } = ctx;
    const sum = S.summary(state, mode, range);
    const months = S.monthly(state, mode, period === '12m' ? 12 : period === '3m' ? 3 : 1);
    const biz = mode === 'business';
    const paid = sum.list.filter((t) => t.status === 'paid');
    const party = (type, title) => card(title, (() => {
      const rows = S.byParty(paid, type).slice(0, 6);
      const max = rows[0] ? rows[0].value : 1;
      return rows.length ? `<div class="stack">${rows.map((r, k) => `<div><div class="bud-h"><b>${esc(r.party)}</b><span>${money(r.value)}</span></div>${barRow(r.value / max, 'var(--accent)', k * 50)}</div>`).join('')}</div>` : empty('Sem dados no período.');
    })(), { cls: 's6' });
    return `<p class="print-head"><b>FinFlow · ${biz ? 'Relatório corporativo' : 'Relatório pessoal'}</b> — ${U.fmtDate(range.from)} a ${U.fmtDate(range.to)}</p>
      <div class="page-actions rise no-print">
        <button class="btn primary" type="button" data-action="export-csv">${icon('download', 18)}Exportar CSV</button>
        <button class="btn" type="button" data-action="print">${icon('printer', 18)}Imprimir / salvar PDF</button>
      </div>
      <div class="grid">
        ${kpi({ label: 'Receitas', value: sum.income, tone: 'pos', ic: 'up', biz })}
        ${kpi({ label: 'Despesas', value: sum.expense, tone: 'neg', ic: 'down', biz })}
        ${kpi({ label: 'Resultado', value: sum.net, ic: 'trend', biz })}
        ${kpi({ label: biz ? 'Margem líquida' : 'Taxa de economia', value: sum.rate, fmt: 'pct', ic: 'target', biz })}
        ${card('Receitas por categoria', catTable(S.byCategory(paid, 'in'), mode, 'in'), { cls: 's6', sub: `Efetivadas · ${PERIOD_NAME[period]}` })}
        ${card('Despesas por categoria', catTable(S.byCategory(paid, 'out'), mode, 'out'), { cls: 's6', sub: `Efetivadas · ${PERIOD_NAME[period]}` })}
        ${biz ? party('in', 'Principais clientes') + party('out', 'Principais fornecedores') : ''}
        ${card('Resumo por mês', `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Mês</th><th class="num">Receitas</th><th class="num">Despesas</th><th class="num">Resultado</th></tr></thead><tbody>${months.map((m) => `<tr><td>${esc(m.label)}/${m.key.slice(0, 4)}</td><td class="num in">${money(m.income)}</td><td class="num out">${money(m.expense)}</td><td class="num">${money(m.net)}</td></tr>`).join('')}</tbody></table></div>`, { cls: 's12' })}
      </div>`;
  }

  const lanc = (mode) => ({ title: 'Lançamentos', sub: mode === 'business' ? 'Contas a pagar, a receber e notas' : 'Tudo o que entra e sai da sua conta', render: lancamentos, mount: mountLancamentos });
  const rel = (mode) => ({ title: 'Relatórios', sub: mode === 'business' ? 'Resultados por categoria, cliente e fornecedor' : 'Entenda para onde seu dinheiro foi', render: relatorios });
  ['personal', 'business'].forEach((m) => { FC.views[m].lancamentos = lanc(m); FC.views[m].relatorios = rel(m); });

  FC.report = { exportCsv };
  FC.vh = { card, kpi, deltaChip, txItem, empty, topN, legend, barRow, statusChip, loadMore, PERIOD_NAME };
})(window.FC);

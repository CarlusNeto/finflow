/**
 * Ferramentas do agente. Rodam no navegador, sobre os dados locais, e só
 * devolvem ao agente o que a pergunta exige. Gravações pedem confirmação.
 */
(function (FC) {
  'use strict';
  const U = FC.util, S = FC.sel, ST = FC.store;
  const r2 = (n) => Math.round(n * 100) / 100;
  const PERIODS = ['month', '3m', '12m'];

  const mode = () => ST.get().mode;
  const fail = (msg) => ({ erro: msg });

  function overview(args) {
    const st = ST.get();
    const period = PERIODS.includes(args.period) ? args.period : 'month';
    const range = S.rangeFor(period);
    const sum = S.summary(st, st.mode, range);
    const paid = sum.list.filter((t) => t.status === 'paid');
    const top = (type) => S.byCategory(paid, type).slice(0, 8).map((c) => ({ categoria: c.category, valor: r2(c.value) }));
    return {
      modo: st.mode === 'business' ? 'corporativo' : 'pessoal',
      periodo: { de: range.from, ate: range.to },
      saldo_total: r2(S.totalBalance(st, st.mode)),
      contas: S.balances(st, st.mode).map((b) => ({ conta: b.name, saldo: r2(b.balance) })),
      receitas_efetivadas: r2(sum.income),
      despesas_efetivadas: r2(sum.expense),
      resultado: r2(sum.net),
      percentual_do_resultado_sobre_receita: r2(sum.rate),
      a_receber_pendente: r2(sum.pendingIn),
      a_pagar_pendente: r2(sum.pendingOut),
      despesas_por_categoria: top('out'),
      receitas_por_categoria: top('in'),
    };
  }

  function listTransactions(args) {
    const st = ST.get();
    const q = String(args.query || '').trim().toLowerCase();
    const limit = Math.min(30, Math.max(1, parseInt(args.limit, 10) || 15));
    const from = U.isValidIso(args.from) ? args.from : '0000-00-00';
    const to = U.isValidIso(args.to) ? args.to : '9999-99-99';
    const list = S.ofMode(st, st.mode).filter((t) =>
      t.date >= from && t.date <= to
      && (args.type !== 'in' && args.type !== 'out' || t.type === args.type)
      && (!args.status || t.status === args.status)
      && (!args.category || t.category.toLowerCase() === String(args.category).toLowerCase())
      && (!q || `${t.desc} ${t.category} ${t.party} ${t.nf}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return {
      total_encontrado: list.length,
      soma_receitas: r2(S.total(list.filter((t) => t.type === 'in'))),
      soma_despesas: r2(S.total(list.filter((t) => t.type === 'out'))),
      itens: list.slice(0, limit).map((t) => ({
        data: t.date, tipo: t.type === 'in' ? 'receita' : 'despesa', descricao: t.desc, categoria: t.category,
        valor: t.amount, situacao: t.status === 'paid' ? 'efetivado' : 'pendente', conta: t.account,
        ...(t.party ? { cliente_fornecedor: t.party } : {}), ...(t.nf ? { nf: t.nf } : {}),
      })),
    };
  }

  function budgetStatus() {
    const st = ST.get();
    if (st.mode !== 'personal') return fail('O orçamento por categoria existe só no modo pessoal.');
    const month = S.rangeFor('month');
    const spent = S.byCategory(st.tx.filter((t) => t.mode === 'personal' && t.type === 'out' && S.within(t, month)), 'out');
    const spentBy = Object.fromEntries(spent.map((s) => [s.category, s.value]));
    const rows = ST.CATEGORIES.personal.out.map((c) => {
      const limit = st.budgets[c] || 0, used = spentBy[c] || 0;
      return { categoria: c, limite: limit, gasto: r2(used), restante: r2(limit - used), percentual_usado: limit > 0 ? r2((used / limit) * 100) : null };
    });
    return { mes: { de: month.from, ate: month.to }, categorias: rows, total_limite: r2(rows.reduce((a, r) => a + r.limite, 0)), total_gasto: r2(rows.reduce((a, r) => a + r.gasto, 0)) };
  }

  function cashForecast() {
    const st = ST.get();
    const p = S.projection(st, st.mode, 13);
    const low = p.points.reduce((a, b) => (b.value < a.value ? b : a));
    return {
      caixa_hoje: r2(p.start), entradas_previstas_90_dias: r2(p.inflow), saidas_previstas_90_dias: r2(p.outflow),
      caixa_em_90_dias: r2(p.end), menor_saldo_previsto: { valor: r2(low.value), ate: low.label },
      primeiras_semanas: p.buckets.slice(0, 6).map((b, i) => ({ semana: i + 1, de: b.from, ate: b.to, entradas: r2(b.inflow), saidas: r2(b.outflow), saldo: r2(b.balance) })),
    };
  }

  async function addTransaction(args, ctx) {
    const m = mode();
    const type = args.type === 'in' ? 'in' : args.type === 'out' ? 'out' : null;
    const amount = Number(args.amount);
    const desc = String(args.desc || '').trim().slice(0, 80);
    const category = String(args.category || '');
    const date = args.date ? String(args.date) : U.todayIso();
    if (!type) return fail('Tipo inválido: use "in" (receita) ou "out" (despesa).');
    if (!(amount > 0) || amount > 1e12) return fail('Valor inválido.');
    if (!desc) return fail('Descrição obrigatória.');
    if (!U.isValidIso(date)) return fail('Data inválida, use AAAA-MM-DD.');
    if (!ST.CATEGORIES[m][type].includes(category)) return fail(`Categoria inválida. Opções: ${ST.CATEGORIES[m][type].join(', ')}.`);
    const status = args.status === 'pending' ? 'pending' : 'paid';
    const label = `${type === 'in' ? 'Receita' : 'Despesa'} · ${U.money(amount)} · ${desc} · ${category} · ${U.fmtDate(date)}${status === 'pending' ? ' · pendente' : ''}`;
    const ok = await ctx.confirm(label);
    if (!ok) return { cancelado: true, mensagem: 'O usuário não confirmou o lançamento.' };
    const saved = ST.addTx({ type, amount, desc, category, date, status, party: args.party, nf: args.nf });
    return saved ? { gravado: true, id_lancamento: saved.id, situacao: saved.status === 'paid' ? 'efetivado' : 'pendente' } : fail('Não foi possível gravar.');
  }

  const TOOLS = {
    get_overview: overview,
    list_transactions: listTransactions,
    get_budget_status: budgetStatus,
    get_cash_forecast: cashForecast,
    add_transaction: addTransaction,
  };
  const LABELS = {
    get_overview: 'Consultando resumo financeiro',
    list_transactions: 'Buscando lançamentos',
    get_budget_status: 'Conferindo o orçamento',
    get_cash_forecast: 'Projetando o caixa',
    add_transaction: 'Preparando lançamento',
  };

  async function run(name, input, ctx) {
    const fn = TOOLS[name];
    if (!fn) return fail('Ferramenta desconhecida.');
    try {
      return await fn(input && typeof input === 'object' ? input : {}, ctx);
    } catch (err) {
      console.error('Falha na ferramenta', name, err);
      return fail('Falha ao executar a ferramenta.');
    }
  }

  FC.agentTools = { run, LABELS };
})(window.FC);

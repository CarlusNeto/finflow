(function (FC) {
  'use strict';
  const U = FC.util;
  const KEY = 'finflow.v1';
  const MODES = ['personal', 'business'];
  const PERIODS = ['month', '3m', '12m'];

  const CATEGORIES = {
    personal: {
      out: ['Moradia', 'Alimentação', 'Transporte', 'Lazer', 'Saúde', 'Educação', 'Assinaturas', 'Outros'],
      in: ['Salário', 'Freelance', 'Investimentos', 'Outros'],
    },
    business: {
      out: ['Folha de pagamento', 'Fornecedores', 'Impostos', 'Marketing', 'Infraestrutura', 'Aluguel', 'Serviços', 'Outros'],
      in: ['Vendas', 'Serviços', 'Recorrência', 'Outros'],
    },
  };
  const ACCOUNTS = {
    personal: ['Conta Corrente', 'Poupança', 'Cartão de Crédito'],
    business: ['Conta PJ', 'Reserva', 'Caixa'],
  };
  const OPENING = {
    personal: { 'Conta Corrente': 3200, 'Poupança': 18500, 'Cartão de Crédito': 0 },
    business: { 'Conta PJ': 85000, 'Reserva': 120000, 'Caixa': 3500 },
  };
  const DEFAULT_BUDGETS = { Moradia: 3200, Alimentação: 1500, Transporte: 700, Lazer: 600, Saúde: 400, Educação: 450, Assinaturas: 250, Outros: 300 };
  const PALETTE = ['#fbbf24', '#fb7185', '#818cf8', '#34d399', '#38bdf8', '#f472b6', '#a78bfa', '#fb923c', '#94a3b8', '#2dd4bf'];

  const colorOf = (cat, mode) => {
    const all = [...new Set([...CATEGORIES[mode].out, ...CATEGORIES[mode].in])];
    const i = all.indexOf(cat);
    return PALETTE[(i < 0 ? all.length : i) % PALETTE.length];
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Normaliza e valida um lançamento. Retorna null se inválido. */
  function cleanTx(t) {
    if (!t || typeof t !== 'object') return null;
    const mode = MODES.includes(t.mode) ? t.mode : null;
    const type = t.type === 'in' || t.type === 'out' ? t.type : null;
    const amount = Number(t.amount);
    if (!mode || !type || !(amount > 0) || amount > 1e12 || !U.isValidIso(t.date)) return null;
    return {
      id: String(t.id || U.uid()),
      mode,
      type,
      desc: String(t.desc || '').trim().slice(0, 80),
      amount: Math.round(amount * 100) / 100,
      category: String(t.category || 'Outros').slice(0, 40),
      date: t.date,
      status: t.status === 'pending' ? 'pending' : 'paid',
      account: ACCOUNTS[mode].includes(t.account) ? t.account : ACCOUNTS[mode][0],
      party: String(t.party || '').trim().slice(0, 60),
      nf: String(t.nf || '').trim().slice(0, 20),
    };
  }

  function seedGoals() {
    const at = (months) => { const d = new Date(); return U.iso(new Date(d.getFullYear(), d.getMonth() + months, 15)); };
    return [
      { id: 'g1', name: 'Reserva de emergência', target: 30000, saved: 18500, deadline: at(8) },
      { id: 'g2', name: 'Viagem ao Japão', target: 18000, saved: 6200, deadline: at(14) },
      { id: 'g3', name: 'Notebook novo', target: 7500, saved: 5800, deadline: at(3) },
      { id: 'g4', name: 'Entrada do apartamento', target: 80000, saved: 21000, deadline: at(36) },
    ];
  }

  function seed() {
    const rnd = mulberry32(20261211);
    const r = (a, b) => Math.round(a + rnd() * (b - a));
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const now = new Date();
    const todayS = U.iso(now);
    const tx = [];
    let n = 0;
    let nf = 1000;
    const add = (mode, type, desc, amount, category, date, extra) => {
      const dateS = U.iso(date);
      const t = cleanTx({ id: 's' + (++n), mode, type, desc, amount, category, date: dateS, status: dateS <= todayS ? 'paid' : 'pending', ...extra });
      if (t) tx.push(t);
    };
    const clients = ['Atlas Logística', 'Nova Era Tech', 'Grupo Meridian', 'Café Aurora', 'Studio Vértice', 'Polo Engenharia'];
    const suppliers = ['Distribuidora Norte', 'Gráfica Ponto', 'TecnoParts', 'Papelaria Central', 'Eletro Sul'];

    for (let m = -12; m <= 3; m++) {
      const base = new Date(now.getFullYear(), now.getMonth() + m, 1);
      const dim = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
      const dayOf = (d) => new Date(base.getFullYear(), base.getMonth(), Math.min(d, dim));
      const rd = (a, b) => (m === 0 ? Math.min(r(a, b), now.getDate()) : r(a, b));
      const future = m > 0;

      // Faturas de meses anteriores já foram pagas; só o mês atual fica no cartão.
      const P = 'personal', cc = 'Conta Corrente', card = m >= 0 ? 'Cartão de Crédito' : 'Conta Corrente';
      add(P, 'in', 'Salário', 8500, 'Salário', dayOf(5), { account: cc });
      add(P, 'in', 'Rendimentos', r(250, 520), 'Investimentos', dayOf(15), { account: 'Poupança' });
      add(P, 'out', 'Aluguel', 2200, 'Moradia', dayOf(10), { account: cc });
      add(P, 'out', 'Energia elétrica', r(120, 230), 'Moradia', dayOf(18), { account: cc });
      add(P, 'out', 'Internet', 119.9, 'Moradia', dayOf(20), { account: cc });
      add(P, 'out', 'Streaming', 55.9, 'Assinaturas', dayOf(12), { account: card });
      add(P, 'out', 'Academia', 129.9, 'Assinaturas', dayOf(8), { account: card });
      add(P, 'out', 'Curso de inglês', 390, 'Educação', dayOf(14), { account: cc });
      if (!future) {
        if (rnd() < 0.55) add(P, 'in', 'Projeto freelance', r(800, 2400), 'Freelance', dayOf(rd(12, 26)), { account: cc });
        for (let k = 0; k < 6; k++) add(P, 'out', pick(['Supermercado', 'Restaurante', 'Padaria', 'Delivery', 'Feira']), r(38, 260), 'Alimentação', dayOf(rd(1, 28)), { account: card });
        add(P, 'out', 'Combustível', r(150, 260), 'Transporte', dayOf(rd(2, 27)), { account: card });
        for (let k = 0; k < 2; k++) add(P, 'out', 'Transporte por app', r(18, 62), 'Transporte', dayOf(rd(2, 27)), { account: card });
        for (let k = 0; k < 2; k++) add(P, 'out', pick(['Cinema', 'Show', 'Passeio', 'Bar com amigos']), r(60, 320), 'Lazer', dayOf(rd(3, 28)), { account: card });
        add(P, 'out', pick(['Farmácia', 'Consulta', 'Exames']), r(80, 380), 'Saúde', dayOf(rd(3, 28)), { account: cc });
      }

      const B = 'business', pj = 'Conta PJ';
      const recNf = () => (future ? '' : String(++nf));
      add(B, 'in', 'Assinaturas SaaS', r(11000, 14500), 'Recorrência', dayOf(1), { account: pj, party: pick(clients), nf: recNf() });
      add(B, 'out', 'Folha + encargos', 36800, 'Folha de pagamento', dayOf(5), { account: pj });
      add(B, 'out', 'Aluguel do escritório', 7800, 'Aluguel', dayOf(10), { account: pj, party: 'Imobiliária Centro' });
      add(B, 'out', 'Nuvem e hospedagem', r(2800, 4200), 'Infraestrutura', dayOf(12), { account: pj, party: 'Cloud Provider' });
      add(B, 'out', 'Internet e telefonia', 690, 'Infraestrutura', dayOf(12), { account: pj });
      add(B, 'out', 'Contabilidade', 1450, 'Serviços', dayOf(15), { account: pj, party: 'Contábil Prime' });
      if (!future) {
        const sales = r(4, 6);
        for (let k = 0; k < sales; k++) {
          const extra = { account: pj, party: pick(clients), nf: String(++nf) };
          if (m === -1 && k === 0) extra.status = 'pending';
          add(B, 'in', 'Projeto de consultoria', r(6000, 26000), 'Vendas', dayOf(rd(2, 28)), extra);
        }
        for (let k = 0; k < 2; k++) add(B, 'in', 'Serviço avulso', r(3000, 9000), 'Serviços', dayOf(rd(3, 27)), { account: pj, party: pick(clients), nf: String(++nf) });
        add(B, 'out', 'Campanhas de marketing', r(2500, 6500), 'Marketing', dayOf(rd(8, 22)), { account: pj, party: 'Agência Pulso' });
        for (let k = 0; k < 3; k++) add(B, 'out', 'Compra de materiais', r(3000, 11000), 'Fornecedores', dayOf(rd(2, 27)), { account: pj, party: pick(suppliers) });
      } else if (m <= 2) {
        for (let k = 0; k < 2; k++) add(B, 'in', 'Projeto de consultoria', r(8000, 20000), 'Vendas', dayOf(r(5, 25)), { account: pj, party: pick(clients) });
        add(B, 'out', 'Compra de materiais', r(4000, 9000), 'Fornecedores', dayOf(r(5, 25)), { account: pj, party: pick(suppliers) });
      }
      const prefix = U.iso(base).slice(0, 7);
      const monthIncome = tx.filter((t) => t.mode === B && t.type === 'in' && t.date.startsWith(prefix)).reduce((a, t) => a + t.amount, 0);
      add(B, 'out', 'DAS · Simples Nacional', Math.round(monthIncome * 0.06 * 100) / 100, 'Impostos', dayOf(20), { account: pj });
    }

    return { v: 1, mode: 'personal', period: 'month', tx, goals: seedGoals(), budgets: { ...DEFAULT_BUDGETS }, taxRate: 6 };
  }

  function sanitize(s) {
    if (!s || typeof s !== 'object' || s.v !== 1 || !Array.isArray(s.tx)) return null;
    const goals = (Array.isArray(s.goals) ? s.goals : [])
      .filter((g) => g && Number(g.target) > 0 && U.isValidIso(g.deadline))
      .map((g) => ({ id: String(g.id || U.uid()), name: String(g.name || 'Meta').slice(0, 60), target: Number(g.target), saved: Math.max(0, Number(g.saved) || 0), deadline: g.deadline }));
    const budgets = { ...DEFAULT_BUDGETS };
    Object.keys(DEFAULT_BUDGETS).forEach((k) => {
      const v = Number(s.budgets && s.budgets[k]);
      if (Number.isFinite(v) && v >= 0) budgets[k] = v;
    });
    const rate = Number(s.taxRate);
    return {
      v: 1,
      mode: MODES.includes(s.mode) ? s.mode : 'personal',
      period: PERIODS.includes(s.period) ? s.period : 'month',
      tx: s.tx.map(cleanTx).filter(Boolean),
      goals,
      budgets,
      taxRate: Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 6,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = sanitize(JSON.parse(raw));
        if (s) return s;
      }
    } catch (err) {
      console.warn('FinFlow: não foi possível ler os dados salvos.', err);
    }
    return seed();
  }

  let state = load();
  const listeners = new Set();
  function commit(next) {
    state = next;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (err) { console.warn('FinFlow: não foi possível salvar.', err); }
    listeners.forEach((fn) => fn(state));
  }

  const api = {
    CATEGORIES, ACCOUNTS, OPENING, MODES, colorOf,
    get: () => state,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setMode(mode) { if (MODES.includes(mode) && mode !== state.mode) commit({ ...state, mode }); },
    setPeriod(period) { if (PERIODS.includes(period) && period !== state.period) commit({ ...state, period }); },
    addTx(input) {
      const t = cleanTx({ ...input, id: U.uid(), mode: state.mode });
      if (!t) return null;
      const done = t.date > U.todayIso() && t.status === 'paid' ? { ...t, status: 'pending' } : t;
      commit({ ...state, tx: [...state.tx, done] });
      return done;
    },
    removeTx(id) {
      const found = state.tx.find((t) => t.id === id);
      if (found) commit({ ...state, tx: state.tx.filter((t) => t.id !== id) });
      return found || null;
    },
    restoreTx(t) { if (t && !state.tx.some((x) => x.id === t.id)) commit({ ...state, tx: [...state.tx, t] }); },
    toggleStatus(id) {
      commit({ ...state, tx: state.tx.map((t) => (t.id === id ? { ...t, status: t.status === 'paid' ? 'pending' : 'paid' } : t)) });
    },
    addGoal({ name, target, saved, deadline }) {
      const g = { id: U.uid(), name: String(name).trim().slice(0, 60), target, saved: Math.max(0, saved || 0), deadline };
      commit({ ...state, goals: [...state.goals, g] });
    },
    contribute(id, amount) {
      commit({ ...state, goals: state.goals.map((g) => (g.id === id ? { ...g, saved: g.saved + amount } : g)) });
    },
    setBudget(cat, limit) {
      if (!(cat in DEFAULT_BUDGETS) || !Number.isFinite(limit) || limit < 0) return;
      commit({ ...state, budgets: { ...state.budgets, [cat]: limit } });
    },
    setTaxRate(rate) { if (Number.isFinite(rate) && rate >= 0 && rate <= 100) commit({ ...state, taxRate: rate }); },
    nextNf() {
      const nums = state.tx.filter((t) => t.mode === 'business').map((t) => parseInt(t.nf, 10)).filter(Number.isFinite);
      return String((nums.length ? Math.max(...nums) : 1000) + 1);
    },
    exportJson: () => JSON.stringify(state, null, 2),
    importJson(text) {
      let parsed;
      try { parsed = sanitize(JSON.parse(text)); } catch (err) { return false; }
      if (!parsed) return false;
      commit(parsed);
      return true;
    },
    reset() { const fresh = seed(); commit({ ...fresh, mode: state.mode, period: state.period }); },
  };
  FC.store = api;
})(window.FC);

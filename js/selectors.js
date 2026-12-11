(function (FC) {
  'use strict';
  const U = FC.util;
  const ST = FC.store;

  const SPAN = { month: 1, '3m': 3, '12m': 12 };

  function rangeFor(period, now = new Date()) {
    const back = SPAN[period] - 1;
    const y = now.getFullYear(), m = now.getMonth();
    return { from: U.iso(new Date(y, m - back, 1)), to: U.iso(new Date(y, m + 1, 0)) };
  }

  function prevRange(period, now = new Date()) {
    const span = SPAN[period];
    const y = now.getFullYear(), m = now.getMonth();
    return { from: U.iso(new Date(y, m - span - (span - 1), 1)), to: U.iso(new Date(y, m - span + 1, 0)) };
  }

  const within = (t, r) => t.date >= r.from && t.date <= r.to;
  const total = (list) => list.reduce((a, t) => a + t.amount, 0);
  const ofMode = (s, mode) => s.tx.filter((t) => t.mode === mode);

  function summary(s, mode, range) {
    const list = ofMode(s, mode).filter((t) => within(t, range));
    const paid = list.filter((t) => t.status === 'paid');
    const pend = list.filter((t) => t.status === 'pending');
    const income = total(paid.filter((t) => t.type === 'in'));
    const expense = total(paid.filter((t) => t.type === 'out'));
    return {
      list,
      income,
      expense,
      net: income - expense,
      pendingIn: total(pend.filter((t) => t.type === 'in')),
      pendingOut: total(pend.filter((t) => t.type === 'out')),
      rate: income > 0 ? ((income - expense) / income) * 100 : 0,
    };
  }

  const delta = (cur, prev) => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

  /** Série mensal; pending=true inclui lançamentos pendentes (regime de competência). */
  function monthly(s, mode, n, { offset = 0, pending = false } = {}) {
    const now = new Date();
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset - i, 1);
      out.push({ key: U.iso(d).slice(0, 7), label: U.MONTHS[d.getMonth()], income: 0, expense: 0 });
    }
    const idx = new Map(out.map((o, i) => [o.key, i]));
    for (const t of s.tx) {
      if (t.mode !== mode || (!pending && t.status !== 'paid')) continue;
      const i = idx.get(t.date.slice(0, 7));
      if (i === undefined) continue;
      if (t.type === 'in') out[i].income += t.amount; else out[i].expense += t.amount;
    }
    out.forEach((o) => { o.net = o.income - o.expense; });
    return out;
  }

  function byCategory(list, type) {
    const map = new Map();
    list.filter((t) => t.type === type).forEach((t) => map.set(t.category, (map.get(t.category) || 0) + t.amount));
    return [...map].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value);
  }

  function byParty(list, type) {
    const map = new Map();
    list.filter((t) => t.type === type && t.party).forEach((t) => map.set(t.party, (map.get(t.party) || 0) + t.amount));
    return [...map].map(([party, value]) => ({ party, value })).sort((a, b) => b.value - a.value);
  }

  function balances(s, mode) {
    const names = ST.ACCOUNTS[mode];
    const map = new Map(names.map((n) => [n, ST.OPENING[mode][n] || 0]));
    for (const t of s.tx) {
      if (t.mode !== mode || t.status !== 'paid') continue;
      const k = map.has(t.account) ? t.account : names[0];
      map.set(k, map.get(k) + (t.type === 'in' ? t.amount : -t.amount));
    }
    return [...map].map(([name, balance]) => ({ name, balance }));
  }
  const totalBalance = (s, mode) => balances(s, mode).reduce((a, b) => a + b.balance, 0);

  const signed = (t) => (t.type === 'in' ? t.amount : -t.amount);

  /** Projeção semanal do caixa a partir dos lançamentos pendentes. */
  function projection(s, mode, weeks = 13) {
    const today = U.todayIso();
    const start = totalBalance(s, mode);
    const buckets = Array.from({ length: weeks }, (_, i) => {
      const from = new Date(U.parse(today)); from.setDate(from.getDate() + i * 7);
      const to = new Date(from); to.setDate(to.getDate() + 6);
      return { from: U.iso(from), to: U.iso(to), inflow: 0, outflow: 0 };
    });
    for (const t of s.tx) {
      if (t.mode !== mode || t.status !== 'pending') continue;
      const w = Math.max(0, Math.floor(U.daysBetween(today, t.date) / 7));
      if (w >= weeks) continue;
      if (t.type === 'in') buckets[w].inflow += t.amount; else buckets[w].outflow += t.amount;
    }
    let bal = start;
    const points = [{ label: 'Hoje', value: start }];
    buckets.forEach((b) => {
      bal += b.inflow - b.outflow;
      b.balance = bal;
      points.push({ label: U.fmtShort(b.to), value: bal });
    });
    return {
      start,
      end: bal,
      points,
      buckets,
      inflow: buckets.reduce((a, b) => a + b.inflow, 0),
      outflow: buckets.reduce((a, b) => a + b.outflow, 0),
    };
  }

  /** Saldo no fim de cada mês: realizado (passado) e projetado (futuro). */
  function balanceSeries(s, mode, past = 6, future = 3) {
    const now = new Date();
    const cur = totalBalance(s, mode);
    const opening = Object.values(ST.OPENING[mode]).reduce((a, b) => a + b, 0);
    const list = ofMode(s, mode);
    const pts = [];
    for (let i = -(past - 1); i <= future; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const end = U.iso(new Date(now.getFullYear(), now.getMonth() + i + 1, 0));
      let value;
      if (i === 0) value = cur;
      else if (i < 0) value = opening + list.filter((t) => t.status === 'paid' && t.date <= end).reduce((a, t) => a + signed(t), 0);
      else value = cur + list.filter((t) => t.status === 'pending' && t.date <= end).reduce((a, t) => a + signed(t), 0);
      pts.push({ label: U.MONTHS[d.getMonth()], value, projected: i > 0 });
    }
    return pts;
  }

  function upcoming(s, mode, type, limit = 5) {
    return ofMode(s, mode)
      .filter((t) => t.status === 'pending' && t.type === type)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      .slice(0, limit);
  }

  FC.sel = { rangeFor, prevRange, within, total, ofMode, summary, delta, monthly, byCategory, byParty, balances, totalBalance, projection, balanceSeries, upcoming };
})(window.FC);

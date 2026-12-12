(function (FC) {
  'use strict';
  const U = FC.util, ST = FC.store, UI = FC.ui;
  const $ = (s, r = document) => r.querySelector(s);
  const viewRoot = $('#view');

  FC.nav = {
    personal: [
      { id: 'dashboard', label: 'Painel', icon: 'grid' },
      { id: 'lancamentos', label: 'Lançamentos', icon: 'list' },
      { id: 'orcamento', label: 'Orçamento', icon: 'pie' },
      { id: 'metas', label: 'Metas', icon: 'target' },
      { id: 'contas', label: 'Contas', icon: 'wallet' },
      { id: 'relatorios', label: 'Relatórios', icon: 'file' },
    ],
    business: [
      { id: 'dashboard', label: 'Painel', icon: 'grid' },
      { id: 'lancamentos', label: 'Lançamentos', icon: 'list' },
      { id: 'fluxo', label: 'Fluxo de caixa', icon: 'trend' },
      { id: 'dre', label: 'DRE', icon: 'table' },
      { id: 'impostos', label: 'Impostos e notas', icon: 'receipt' },
      { id: 'relatorios', label: 'Relatórios', icon: 'file' },
    ],
  };

  let animateNext = true;
  let suspended = false;
  let scheduled = false;

  function ctxNow() {
    const state = ST.get();
    return { state, mode: state.mode, period: state.period, range: FC.sel.rangeFor(state.period), prev: FC.sel.prevRange(state.period) };
  }

  function currentId(mode) {
    const h = location.hash.replace(/^#\/?/, '');
    const ids = FC.nav[mode].map((n) => n.id);
    return ids.includes(h) ? h : ids[0];
  }

  function renderNav(mode, id) {
    $('#nav').innerHTML = FC.nav[mode].map((n) =>
      `<a class="dock-i" href="#/${n.id}" ${n.id === id ? 'aria-current="page"' : ''} aria-label="${U.esc(n.label)}">${U.icon(n.icon, 22)}<span class="tag">${U.esc(n.label)}</span></a>`).join('');
  }

  /** Efeito "lupa": os ícones crescem conforme a proximidade do cursor. */
  function initDock() {
    const wrap = $('.dock-wrap');
    const items = () => [...wrap.querySelectorAll('.dock-i')];
    wrap.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || FC.fx.reduced()) return;
      items().forEach((el) => {
        const r = el.getBoundingClientRect();
        const d = Math.abs(e.clientX - (r.left + r.width / 2));
        el.style.setProperty('--s', (1 + 0.55 * Math.max(0, 1 - d / 120)).toFixed(3));
      });
    });
    wrap.addEventListener('pointerleave', () => items().forEach((el) => el.style.setProperty('--s', 1)));
    const btn = $('#dataBtn'), menu = $('#dataMenu');
    const setOpen = (open) => { menu.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(!menu.classList.contains('open')); });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  }

  function renderChrome(ctx, id) {
    document.documentElement.dataset.mode = ctx.mode;
    document.querySelectorAll('#modeSwitch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === ctx.mode)));
    $('#period').value = ctx.period;
    renderNav(ctx.mode, id);
    const view = FC.views[ctx.mode][id];
    $('#pageTitle').textContent = view.title;
    $('#pageSub').textContent = view.sub;
    document.title = `${view.title} · FinFlow ${ctx.mode === 'business' ? 'Corporativo' : 'Pessoal'}`;
  }

  function renderAll(animate) {
    const ctx = ctxNow();
    const id = currentId(ctx.mode);
    const view = FC.views[ctx.mode][id];
    renderChrome(ctx, id);
    viewRoot.classList.toggle('no-anim', !animate);
    try {
      viewRoot.innerHTML = view.render(ctx);
      if (view.mount) view.mount(viewRoot, ctx);
    } catch (err) {
      console.error('FinFlow: falha ao desenhar a tela', err);
      viewRoot.innerHTML = '<section class="card"><div class="empty"><p>Não foi possível exibir esta tela. Tente restaurar os dados de exemplo.</p></div></section>';
    }
    FC.fx.run(viewRoot, animate);
  }

  function scheduleRender() {
    if (suspended || scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const animate = animateNext;
      animateNext = false;
      renderAll(animate);
    });
  }

  /** Troca de modo com revelação circular a partir do botão clicado. */
  function switchMode(next, origin) {
    if (next === ST.get().mode) return;
    const apply = () => {
      suspended = true;
      ST.setMode(next);
      suspended = false;
      renderAll(true);
    };
    if (!document.startViewTransition || FC.fx.reduced()) { apply(); return; }
    const r = origin.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const t = document.startViewTransition(apply);
    t.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 800, easing: 'cubic-bezier(.65, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    }).catch(() => {});
  }

  const actions = {
    'new-tx': () => UI.txForm(),
    'new-nf': () => UI.txForm({ type: 'in', title: 'Nova nota fiscal', nf: ST.nextNf() }),
    toggle: (el) => ST.toggleStatus(el.dataset.id),
    delete: (el) => {
      const removed = ST.removeTx(el.dataset.id);
      if (removed) UI.toast('Lançamento excluído', { undo: () => ST.restoreTx(removed) });
    },
    contribute: (el) => UI.contributeForm(el.dataset.id),
    'new-goal': () => UI.goalForm(),
    'export-csv': () => FC.report.exportCsv(ctxNow()),
    print: () => window.print(),
    more: () => FC.vh.loadMore(),
    reset: () => UI.confirmReset(),
    'backup-export': () => {
      const url = URL.createObjectURL(new Blob([ST.exportJson()], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `finflow-backup-${U.todayIso()}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      UI.toast('Backup salvo na pasta Downloads');
    },
    'backup-import': () => $('#backupFile').click(),
  };

  async function importBackup(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { UI.toast('Arquivo grande demais para ser um backup'); return; }
    animateNext = true;
    UI.toast(ST.importJson(await file.text()) ? 'Backup carregado' : 'Arquivo de backup inválido');
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el && actions[el.dataset.action]) actions[el.dataset.action](el);
    });
    document.querySelectorAll('#modeSwitch button').forEach((b) => b.addEventListener('click', () => switchMode(b.dataset.mode, b)));
    $('#backupFile').addEventListener('change', importBackup);
    $('#period').addEventListener('change', (e) => { animateNext = true; ST.setPeriod(e.target.value); });
    window.addEventListener('hashchange', () => { animateNext = true; scheduleRender(); });

    viewRoot.addEventListener('change', (e) => {
      const t = e.target;
      if (t.matches('[data-budget]')) {
        const v = Number(t.value);
        if (Number.isFinite(v) && v >= 0) { ST.setBudget(t.dataset.budget, v); UI.toast('Limite atualizado'); }
      } else if (t.matches('[data-taxrate]')) {
        const v = Number(t.value);
        if (Number.isFinite(v) && v >= 0 && v <= 100) ST.setTaxRate(v);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !$('#dlg').open) {
        e.preventDefault(); UI.txForm();
      }
    });

    let lastW = innerWidth, timer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (innerWidth !== lastW) { lastW = innerWidth; renderAll(false); } }, 180);
    });
  }

  function init() {
    document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = U.icon(el.dataset.icon, 18); });
    UI.initDialog();
    FC.fx.initGlow();
    initDock();
    FC.agent.init();
    bindEvents();
    ST.subscribe(scheduleRender);
    renderAll(true);
  }

  init();
})(window.FC);

(function (FC) {
  'use strict';
  const U = FC.util;
  const ST = FC.store;
  const { esc } = U;

  const dlg = () => document.getElementById('dlg');

  function openForm({ title, body, submit = 'Salvar', onSubmit, onOpen }) {
    const d = dlg();
    const form = d.querySelector('form');
    form.innerHTML = `<header class="dlg-h"><h2 id="dlgTitle">${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Fechar">${U.icon('plus', 18).replace('<svg', '<svg style="transform:rotate(45deg)"')}</button></header>
      <div class="dlg-b">${body}</div><p class="form-err" role="alert" hidden></p>
      <footer class="dlg-f"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary" type="submit">${esc(submit)}</button></footer>`;
    const errEl = form.querySelector('.form-err');
    form.onsubmit = (e) => {
      e.preventDefault();
      const err = onSubmit(new FormData(form));
      if (err) { errEl.textContent = err; errEl.hidden = false; return; }
      d.close();
    };
    if (onOpen) onOpen(form);
    d.showModal();
    const first = form.querySelector('input:not([type=radio]), select');
    if (first) first.focus();
  }

  function initDialog() {
    const d = dlg();
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
  }

  function toast(msg, { undo } = {}) {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Desfazer</button>' : ''}`;
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 350); };
    if (undo) el.querySelector('button').addEventListener('click', () => { undo(); close(); });
    box.append(el);
    setTimeout(close, 5200);
  }

  const options = (list, sel) => list.map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');

  function txForm(preset = {}) {
    const mode = ST.get().mode;
    const biz = mode === 'business';
    const type = preset.type === 'in' ? 'in' : 'out';
    const body = `
      <div class="seg" role="radiogroup" aria-label="Tipo de lançamento">
        <label class="seg-o in"><input type="radio" name="type" value="in" ${type === 'in' ? 'checked' : ''}><span>Receita</span></label>
        <label class="seg-o out"><input type="radio" name="type" value="out" ${type === 'out' ? 'checked' : ''}><span>Despesa</span></label>
      </div>
      <div class="row2">
        <label class="fld"><span>Valor (R$)</span><input name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off" required></label>
        <label class="fld"><span>Data</span><input type="date" name="date" value="${U.todayIso()}" required></label>
      </div>
      <label class="fld"><span>Descrição</span><input name="desc" maxlength="80" placeholder="${biz ? 'Ex.: Projeto de consultoria' : 'Ex.: Supermercado'}" autocomplete="off" required></label>
      <div class="row2">
        <label class="fld"><span>Categoria</span><select name="category"></select></label>
        <label class="fld"><span>Conta</span><select name="account">${options(ST.ACCOUNTS[mode])}</select></label>
      </div>
      ${biz ? `<div class="row2">
        <label class="fld"><span>Cliente / fornecedor</span><input name="party" maxlength="60" autocomplete="off"></label>
        <label class="fld"><span>Nº da nota fiscal</span><input name="nf" maxlength="20" value="${esc(preset.nf || '')}" autocomplete="off"></label>
      </div>` : ''}
      <label class="fld"><span>Situação</span><select name="status"><option value="paid">Efetivado</option><option value="pending">Pendente (a pagar / a receber)</option></select></label>`;
    openForm({
      title: preset.title || 'Novo lançamento',
      body,
      submit: 'Adicionar',
      onOpen(form) {
        const fill = () => {
          const t = form.querySelector('input[name=type]:checked').value;
          form.elements.category.innerHTML = options(ST.CATEGORIES[mode][t]);
        };
        form.querySelectorAll('input[name=type]').forEach((r) => r.addEventListener('change', fill));
        fill();
      },
      onSubmit(fd) {
        const t = fd.get('type');
        const amount = U.parseMoney(fd.get('amount'));
        const desc = String(fd.get('desc') || '').trim();
        const date = String(fd.get('date') || '');
        if (!(amount > 0) || amount > 1e12) return 'Informe um valor maior que zero.';
        if (!desc) return 'Informe uma descrição.';
        if (!U.isValidIso(date)) return 'Informe uma data válida.';
        const category = String(fd.get('category'));
        if (!ST.CATEGORIES[mode][t].includes(category)) return 'Escolha uma categoria válida.';
        const saved = ST.addTx({ type: t, amount, desc, date, category, account: fd.get('account'), status: fd.get('status'), party: fd.get('party'), nf: fd.get('nf') });
        if (!saved) return 'Não foi possível salvar o lançamento.';
        toast(t === 'in' ? 'Receita adicionada' : 'Despesa adicionada');
        return null;
      },
    });
  }

  function goalForm() {
    const next = U.iso(new Date(new Date().getFullYear() + 1, new Date().getMonth(), 15));
    openForm({
      title: 'Nova meta',
      submit: 'Criar meta',
      body: `<label class="fld"><span>Nome da meta</span><input name="name" maxlength="60" placeholder="Ex.: Viagem de férias" required></label>
        <div class="row2"><label class="fld"><span>Valor alvo (R$)</span><input name="target" inputmode="decimal" required></label>
        <label class="fld"><span>Já guardado (R$)</span><input name="saved" inputmode="decimal" placeholder="0,00"></label></div>
        <label class="fld"><span>Prazo</span><input type="date" name="deadline" value="${next}" required></label>`,
      onSubmit(fd) {
        const name = String(fd.get('name') || '').trim();
        const target = U.parseMoney(fd.get('target'));
        const saved = U.parseMoney(fd.get('saved')) || 0;
        const deadline = String(fd.get('deadline'));
        if (!name) return 'Dê um nome para a meta.';
        if (!(target > 0)) return 'Informe um valor alvo maior que zero.';
        if (!(saved >= 0)) return 'O valor guardado não pode ser negativo.';
        if (!U.isValidIso(deadline)) return 'Informe um prazo válido.';
        ST.addGoal({ name, target, saved, deadline });
        toast('Meta criada');
        return null;
      },
    });
  }

  function contributeForm(id) {
    const g = ST.get().goals.find((x) => x.id === id);
    if (!g) return;
    openForm({
      title: `Aportar em “${g.name}”`,
      submit: 'Aportar',
      body: `<p>Faltam ${U.money(Math.max(0, g.target - g.saved))} para concluir esta meta.</p>
        <label class="fld"><span>Valor do aporte (R$)</span><input name="amount" inputmode="decimal" placeholder="0,00" required></label>`,
      onSubmit(fd) {
        const amount = U.parseMoney(fd.get('amount'));
        if (!(amount > 0) || amount > 1e12) return 'Informe um valor maior que zero.';
        ST.contribute(id, amount);
        toast('Aporte registrado');
        return null;
      },
    });
  }

  function confirmReset() {
    openForm({
      title: 'Restaurar dados de exemplo',
      submit: 'Restaurar',
      body: '<p>Isso substitui todos os lançamentos, metas e orçamentos atuais pelos dados de demonstração. Essa ação não pode ser desfeita.</p>',
      onSubmit() { ST.reset(); toast('Dados de exemplo restaurados'); return null; },
    });
  }

  FC.ui = { openForm, initDialog, toast, txForm, goalForm, contributeForm, confirmReset };
})(window.FC);

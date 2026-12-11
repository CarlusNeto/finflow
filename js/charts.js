(function (FC) {
  'use strict';
  const U = FC.util;
  const { esc, money } = U;

  function showTip(html, x, y) {
    const t = document.getElementById('tip');
    t.innerHTML = html;
    t.classList.add('on');
    const nx = Math.min(innerWidth - t.offsetWidth - 8, Math.max(8, x + 14));
    const ny = Math.max(8, y - t.offsetHeight - 14);
    t.style.transform = `translate(${nx}px, ${ny}px)`;
  }
  const hideTip = () => document.getElementById('tip').classList.remove('on');

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }

  /** Barras agrupadas: receitas x despesas por mês. */
  function bars(el, rows, opt = {}) {
    const W = Math.max(260, el.clientWidth), H = opt.h || 260;
    const m = { l: 46, r: 8, t: 12, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const max = niceMax(Math.max(1, ...rows.flatMap((r) => [r.income, r.expense])));
    const gw = iw / rows.length;
    const bw = Math.min(22, gw * 0.3);
    let g = '';
    for (let i = 0; i <= 4; i++) {
      const y = m.t + ih - (ih * i) / 4;
      g += `<line class="grid-l" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/><text class="ax" x="${m.l - 8}" y="${y + 4}" text-anchor="end">${U.compact((max * i) / 4)}</text>`;
    }
    rows.forEach((r, i) => {
      const cx = m.l + gw * i + gw / 2;
      const hi = (ih * r.income) / max, he = (ih * r.expense) / max;
      g += `<g class="grp" data-i="${i}">
        <rect class="hit" x="${m.l + gw * i}" y="${m.t}" width="${gw}" height="${ih}" rx="8"/>
        <rect class="bar pos" style="--d:${i * 70}ms" x="${cx - bw - 2}" y="${m.t + ih - hi}" width="${bw}" height="${hi}" rx="5"/>
        <rect class="bar neg" style="--d:${i * 70 + 60}ms" x="${cx + 2}" y="${m.t + ih - he}" width="${bw}" height="${he}" rx="5"/>
        <text class="ax" x="${cx}" y="${H - 8}" text-anchor="middle">${esc(r.label)}</text></g>`;
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(opt.label || 'Receitas e despesas por mês')}">${g}</svg>`;
    el.querySelectorAll('.grp').forEach((grp) => {
      const r = rows[Number(grp.dataset.i)];
      grp.addEventListener('pointermove', (e) => showTip(
        `<b>${esc(r.label)}</b><span class="tp">Receitas ${money(r.income)}</span><br><span class="tn">Despesas ${money(r.expense)}</span><br>Resultado ${money(r.income - r.expense)}`, e.clientX, e.clientY));
      grp.addEventListener('pointerleave', hideTip);
    });
  }

  function smooth(p) {
    if (p.length < 2) return '';
    let d = `M${p[0][0]},${p[0][1]}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      d += `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
    }
    return d;
  }

  let gid = 0;
  /** Área suave com trecho projetado tracejado. pts: [{label, value, projected}] */
  function area(el, pts, opt = {}) {
    const W = Math.max(260, el.clientWidth), H = opt.h || 260;
    const m = { l: 54, r: 14, t: 14, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const vals = pts.map((p) => p.value);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = (hi - lo) * 0.18 || Math.abs(hi) * 0.1 || 1;
    lo = lo >= 0 ? Math.max(0, lo - pad) : lo - pad;
    hi += pad;
    const xs = pts.map((_, i) => m.l + (pts.length === 1 ? iw / 2 : (iw * i) / (pts.length - 1)));
    const ys = pts.map((p) => m.t + ih * (1 - (p.value - lo) / (hi - lo)));
    const xy = pts.map((_, i) => [xs[i], ys[i]]);
    let lastActual = pts.length - 1;
    pts.forEach((p, i) => { if (!p.projected) lastActual = i; });
    const id = 'ga' + ++gid;
    let g = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".38"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>`;
    for (let i = 0; i <= 4; i++) {
      const y = m.t + ih - (ih * i) / 4;
      g += `<line class="grid-l" x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}"/><text class="ax" x="${m.l - 8}" y="${y + 4}" text-anchor="end">${U.compact(lo + ((hi - lo) * i) / 4)}</text>`;
    }
    const full = smooth(xy);
    g += `<path class="area" d="${full}L${xs[xs.length - 1]},${m.t + ih}L${xs[0]},${m.t + ih}Z" fill="url(#${id})"/>`;
    g += `<path class="line" pathLength="1" d="${smooth(xy.slice(0, lastActual + 1))}"/>`;
    if (lastActual < pts.length - 1) g += `<path class="line proj" pathLength="1" d="${smooth(xy.slice(lastActual))}"/>`;
    const step = Math.ceil(pts.length / 8);
    pts.forEach((p, i) => { if (i % step === 0 || i === pts.length - 1) g += `<text class="ax" x="${xs[i]}" y="${H - 8}" text-anchor="middle">${esc(p.label)}</text>`; });
    g += `<line class="hline" y1="${m.t}" y2="${m.t + ih}"/><circle class="hdot" r="5.5"/><rect class="ov" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(opt.label || 'Evolução do saldo')}">${g}</svg>`;

    const svg = el.querySelector('svg');
    const dot = svg.querySelector('.hdot'), line = svg.querySelector('.hline');
    const ov = svg.querySelector('.ov');
    ov.addEventListener('pointermove', (e) => {
      const rect = svg.getBoundingClientRect();
      const px = ((e.clientX - rect.left) * W) / rect.width;
      let best = 0;
      xs.forEach((x, i) => { if (Math.abs(x - px) < Math.abs(xs[best] - px)) best = i; });
      dot.setAttribute('cx', xs[best]); dot.setAttribute('cy', ys[best]);
      line.setAttribute('x1', xs[best]); line.setAttribute('x2', xs[best]);
      dot.style.opacity = 1; line.style.opacity = 1;
      const p = pts[best];
      showTip(`<b>${esc(p.label)}${p.projected ? ' · projetado' : ''}</b>${money(p.value)}`, e.clientX, e.clientY);
    });
    ov.addEventListener('pointerleave', () => { dot.style.opacity = 0; line.style.opacity = 0; hideTip(); });
  }

  /** Rosca com legenda interativa. items: [{label, value, color}] */
  function donut(el, items, opt = {}) {
    const size = 190, stroke = 24, r = (size - stroke) / 2, C = 2 * Math.PI * r, cx = size / 2;
    const total = items.reduce((a, i) => a + i.value, 0);
    if (!(total > 0)) {
      el.innerHTML = `<div class="donut"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"/></svg><div class="donut-c"><small>Sem dados</small></div></div>`;
      return;
    }
    let off = 0;
    const segs = items.map((it, i) => {
      const len = (C * it.value) / total;
      const gap = items.length > 1 ? 3 : 0;
      const s = `<circle class="dseg" data-i="${i}" cx="${cx}" cy="${cx}" r="${r}" stroke="${esc(it.color)}" stroke-width="${stroke}" stroke-dasharray="${Math.max(len - gap, 0.5)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 ${cx} ${cx})" style="--C:${C};--d:${i * 90}ms"/>`;
      off += len;
      return s;
    }).join('');
    el.innerHTML = `<div class="donut"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(opt.label || 'Distribuição por categoria')}">${segs}</svg><div class="donut-c"><small>${esc(opt.centerLabel || 'Total')}</small><b>${U.compact(total)}</b></div></div>`;
    el.querySelectorAll(".dseg").forEach((seg) => {
      const it = items[Number(seg.dataset.i)];
      seg.addEventListener('pointermove', (e) => showTip(`<b>${esc(it.label)}</b>${money(it.value)} · ${U.pct((it.value / total) * 100, 0)}`, e.clientX, e.clientY));
      seg.addEventListener('pointerleave', hideTip);
    });
  }

  /** Anel de progresso (HTML pronto). */
  function ring(percent, { size = 120, stroke = 12, color = 'var(--accent)', label = '', sub = '' } = {}) {
    const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    const r = (size - stroke) / 2, C = 2 * Math.PI * r, cx = size / 2;
    return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="rg-bg" cx="${cx}" cy="${cx}" r="${r}" stroke-width="${stroke}"/><circle class="rg" cx="${cx}" cy="${cx}" r="${r}" stroke-width="${stroke}" stroke="${color}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p / 100)}" style="--C:${C}"/></svg><div class="ring-c"><b style="font-size:${Math.round(size / 5)}px">${esc(label || U.pct(p, 0))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  }

  /** Minigráfico de linha (HTML pronto). */
  function spark(values, w = 120, h = 36) {
    if (values.length < 2) return '';
    const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
    const pts = values.map((v, i) => [(w * i) / (values.length - 1), h - 4 - ((v - lo) / span) * (h - 8)]);
    return `<svg class="spark" width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${smooth(pts)}" vector-effect="non-scaling-stroke"/></svg>`;
  }

  FC.charts = { bars, area, donut, ring, spark };
})(window.FC);


(function () {
  const L = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['R$ ', '']});
  const f0 = L.format(',.0f'), f1 = L.format(',.1f');
  window.FR = {
    brl: (v) => {
      const a = Math.abs(v);
      if (a >= 1e6) return 'R$ ' + L.format(',.2f')(v / 1e6) + ' mi';
      if (a >= 1e3) return 'R$ ' + L.format(',.1f')(v / 1e3) + ' mil';
      return 'R$ ' + f0(v);
    },
    brlFull: (v) => L.format(',.2f')(v),
    pct: (v) => f1(v) + '%',
    dias: (v) => f0(v) + ' dias',
    int: (v) => f0(v),
    num: f0,
    mes: (s) => { const m = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez']; return m[+s.slice(5, 7) - 1] + '/' + s.slice(2, 4); },
    tip(box) { let t = box.querySelector('.fr-tip'); if (!t) { t = document.createElement('div'); t.className = 'fr-tip'; t.hidden = true; box.appendChild(t); } return t; },
    showTip(box, t, html, ev) {
      t.replaceChildren(); html.forEach(([k, v]) => { const d = document.createElement('div'); if (k) { const s = document.createElement('span'); s.className = 'm'; s.textContent = k + ': '; d.appendChild(s); } d.appendChild(document.createTextNode(v)); t.appendChild(d); });
      t.hidden = false; const r = box.getBoundingClientRect(); let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12;
      if (x + t.offsetWidth > r.width) x = Math.max(0, ev.clientX - r.left - t.offsetWidth - 12);
      t.style.left = x + 'px'; t.style.top = y + 'px';
    },
    status(el, st) {
      if (st.status === 'ok') return true;
      el.replaceChildren(); const p = document.createElement('p'); p.className = 'nt';
      p.textContent = st.status === 'loading' ? 'Carregando…' : st.status === 'error' ? 'Não foi possível carregar estes dados.' : '—';
      el.appendChild(p); return false;
    }
  };
})();

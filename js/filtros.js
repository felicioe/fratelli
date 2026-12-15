
// ---------- filtros e abas ----------
dash.draw('f_periodo', (sel) => {
  if (!sel.options.length) {
    [['3', 'Últimos 3 meses'], ['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses'], ['18', 'Últimos 18 meses']].forEach(([v, t]) => sel.appendChild(new Option(t, v)));
    sel.onchange = () => dash.setParams({periodo: sel.value});
  }
  sel.value = String(dash.params().periodo || '12');
});

dash.draw('f_sel', (sel) => {
  const k = sel.dataset.param, st = dash.data(sel.dataset.source);
  const vals = st.status === 'ok' ? [...new Set(st.data.map((r) => r[k]))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR')) : [];
  const cur = dash.params()[k] || '';
  sel.replaceChildren(new Option(sel.dataset.all, ''), ...vals.map((v) => new Option(v, v)));
  sel.value = vals.includes(cur) ? cur : '';
  sel.onchange = () => dash.setParams({[k]: sel.value || null});
});

(function () {
  const btn = document.getElementById('limpar');
  if (btn) btn.addEventListener('click', () => dash.resetParams());
  const tabs = [...document.querySelectorAll('.fr-tab')];
  const open = (id) => {
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === id)));
    document.querySelectorAll('.fr-sec').forEach((s) => { s.hidden = s.id !== id; });
    dash.setLink(id);
  };
  tabs.forEach((t) => t.addEventListener('click', () => open(t.dataset.tab)));
  const h = (location.hash || '').slice(1);
  if (h === 'pagar') open('pagar');
  let prev = null;
  window.addEventListener('beforeprint', () => { prev = [...document.querySelectorAll('.fr-sec')].map((s) => s.hidden); document.querySelectorAll('.fr-sec').forEach((s) => { s.hidden = false; }); });
  window.addEventListener('afterprint', () => { if (prev) document.querySelectorAll('.fr-sec').forEach((s, i) => { s.hidden = prev[i]; }); prev = null; });
})();

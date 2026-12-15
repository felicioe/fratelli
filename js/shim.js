// Mini-runtime que substitui a API "dash" do Claude Data, para rodar o painel fora do Claude.
(function () {
  const sources = {};           // id -> {status, data, message}
  const calcs = {};             // id -> {inputs, fn, memo, ver}
  const draws = {};             // nome -> fn
  let params = {periodo: '12'};
  const defaults = {...params};
  let ver = 0, pending = false;

  function data(id) {
    if (sources[id]) return sources[id];
    const c = calcs[id];
    if (!c) return {status: 'missing', data: []};
    const ins = c.inputs.map(data);
    const bad = ins.find((s) => s.status !== 'ok');
    if (bad) return {status: bad.status, data: null, message: bad.message};
    if (c.ver !== ver) {
      try { c.memo = {status: 'ok', data: c.fn(...ins.map((s) => s.data))}; }
      catch (e) { console.error('Cálculo', id, e); c.memo = {status: 'error', data: null, message: e.message}; }
      c.ver = ver;
    }
    return c.memo;
  }

  function renderAll() {
    pending = false;
    for (const [name, fn] of Object.entries(draws)) {
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
        if (el.closest('[hidden]')) return;
        try { fn(el); } catch (e) { console.error('Desenho', name, e); }
      });
    }
  }
  function schedule() { if (!pending) { pending = true; requestAnimationFrame(renderAll); } }

  window.dash = {
    data,
    calc: (id, o) => { calcs[id] = {...o, ver: -1}; },
    draw: (name, fn) => { draws[name] = typeof fn === 'function' ? fn : (el) => fn.update(el, fn.mount && fn.mount(el)); schedule(); },
    draw_run: renderAll,
    params: () => ({...params}),
    setParams: (o) => { for (const [k, v] of Object.entries(o)) { if (v == null || v === '') delete params[k]; else params[k] = v; } ver++; schedule(); },
    resetParams: () => { params = {...defaults}; ver++; schedule(); },
    setLink: (id) => { history.replaceState(null, '', '#' + id); schedule(); },
    onData: (fn) => { fn(); },
    refresh: () => {},
    colors: ['#012080', '#3b6fd8', '#7fa3ea', '#f47230', '#2d6a4f', '#8a5cc2'],
    setSource: (id, s) => { sources[id] = s; ver++; schedule(); }
  };
  ['receber', 'pagar'].forEach((id) => { sources[id] = {status: 'loading', data: []}; });
  let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(renderAll, 150); });
})();

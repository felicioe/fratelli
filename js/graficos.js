
// ---------- desenhos ----------
dash.draw('database', (el) => {
  const st = dash.data('data_base');
  el.textContent = st.status === 'ok' && st.data ? d3.utcFormat('%d/%m/%Y')(new Date(st.data + 'T00:00:00Z')) : '—';
});

dash.draw('kpi', (el) => {
  const st = dash.data(el.dataset.source);
  if (st.status !== 'loading') el.classList.remove('dash-skeleton');
  const row = st.status === 'ok' && st.data && st.data[0];
  const v = row ? row[el.dataset.field] : null;
  el.textContent = v == null ? '—' : FR[el.dataset.fmt](v);
});

function frBars(el, st, cfg) {
  if (!FR.status(el, st)) return;
  const rows = st.data;
  const W = Math.max(280, el.clientWidth), H = 260, m = {t: 10, r: cfg.line ? 44 : 10, b: 28, l: 56};
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', cfg.aria);
  const x = d3.scaleBand().domain(rows.map((d) => d[cfg.x])).range([m.l, W - m.r]).padding(0.25);
  const tot = (d) => d3.sum(cfg.series, (s) => d[s.key]);
  const y = d3.scaleLinear().domain([0, d3.max(rows, tot) || 1]).nice().range([H - m.b, m.t]);
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat((v) => FR.brl(v).replace('R$ ', '')))
    .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-grid)'));
  const step = Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l - m.r) / 52)));
  svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat((v, i) => (i % step ? '' : cfg.xfmt(v))).tickSize(0))
    .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).selectAll('text').attr('dy', '1.1em');
  const stack = d3.stack().keys(cfg.series.map((s) => s.key))(rows);
  stack.forEach((layer, i) => svg.append('g').selectAll('rect').data(layer).join('rect')
    .attr('x', (d) => x(d.data[cfg.x])).attr('width', x.bandwidth()).attr('y', (d) => y(d[1])).attr('height', (d) => Math.max(0, y(d[0]) - y(d[1])))
    .style('fill', cfg.series[i].color()));
  if (cfg.line) {
    const y2 = d3.scaleLinear().domain([0, d3.max(rows, (d) => d[cfg.line.key]) || 1]).nice().range([H - m.b, m.t]);
    svg.append('g').attr('transform', `translate(${W - m.r},0)`).call(d3.axisRight(y2).ticks(5).tickFormat(cfg.line.fmt)).call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').remove());
    const ln = d3.line().x((d) => x(d[cfg.x]) + x.bandwidth() / 2).y((d) => y2(d[cfg.line.key]));
    svg.append('path').datum(rows).attr('d', ln).style('fill', 'none').style('stroke', 'var(--color-fg)').style('stroke-width', 2);
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('r', 3).attr('cx', (d) => x(d[cfg.x]) + x.bandwidth() / 2).attr('cy', (d) => y2(d[cfg.line.key])).style('fill', 'var(--color-fg)');
  }
  const tip = FR.tip(el);
  svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d[cfg.x])).attr('width', x.bandwidth()).attr('y', m.t).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('mousemove', (ev, d) => FR.showTip(el, tip, cfg.tip(d), ev)).on('mouseleave', () => { tip.hidden = true; });
  el.querySelectorAll('svg').forEach((s) => s.remove());
  el.querySelectorAll('p').forEach((s) => s.remove());
  el.prepend(svg.node());
}

dash.draw('safra_r', (el) => frBars(el, dash.data('rec_safra'), {
  x: 'mes', xfmt: FR.mes, aria: 'Valor vencido por mês: pago em dia, pago com atraso e em aberto',
  series: [{key: 'em_dia', color: () => 'var(--color-ok)'}, {key: 'em_atraso', color: () => 'var(--color-warn)'}, {key: 'aberto', color: () => 'var(--color-bad)'}],
  line: {key: 'inad_pct', fmt: (v) => v + '%'},
  tip: (d) => [['', FR.mes(d.mes)], ['Venceu', FR.brl(d.valor)], ['Pago em dia', FR.brl(d.em_dia)], ['Pago com atraso', FR.brl(d.em_atraso)], ['Em aberto', FR.brl(d.aberto)], ['% em aberto', FR.pct(d.inad_pct)]]
}));

dash.draw('mes_r', (el) => frBars(el, dash.data('rec_mes'), {
  x: 'mes', xfmt: FR.mes, aria: 'Recebimentos e PMR por mês',
  series: [{key: 'valor', color: () => dash.colors[0]}], line: {key: 'dias', fmt: (v) => v + 'd'},
  tip: (d) => [['', FR.mes(d.mes)], ['Recebido', FR.brl(d.valor)], ['PMR', FR.dias(d.dias)]]
}));

dash.draw('mes_p', (el) => frBars(el, dash.data('pag_mes'), {
  x: 'mes', xfmt: FR.mes, aria: 'Pagamentos e PMP por mês',
  series: [{key: 'valor', color: () => dash.colors[0]}], line: {key: 'dias', fmt: (v) => v + 'd'},
  tip: (d) => [['', FR.mes(d.mes)], ['Pago', FR.brl(d.valor)], ['PMP', FR.dias(d.dias)]]
}));

dash.draw('agenda_p', (el) => frBars(el, dash.data('pag_agenda'), {
  x: 'periodo', xfmt: (v) => v.split('–')[0], aria: 'Saldo a pagar vencido e por semana',
  series: [{key: 'valor', color: () => dash.colors[0]}],
  tip: (d) => [['', d.periodo], ['Saldo', FR.brl(d.valor)]]
}));

dash.draw('aging_r', (el) => {
  const st = dash.data('rec_aging');
  if (!FR.status(el, st)) return;
  const rows = st.data, W = Math.max(280, el.clientWidth), rh = 26, m = {t: 4, r: 92, l: 112};
  const H = rows.length * rh + m.t;
  const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.valor) || 1]).range([0, W - m.l - m.r]);
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Aging do contas a receber');
  const g = svg.selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${m.t + i * rh})`);
  g.append('text').attr('x', m.l - 8).attr('y', rh / 2).attr('dy', '.35em').attr('text-anchor', 'end').text((d) => d.faixa);
  g.append('rect').attr('x', m.l).attr('y', 4).attr('height', rh - 8).attr('width', (d) => Math.max(1, x(d.valor))).attr('rx', 2)
    .style('fill', (d) => (d.vencido ? 'var(--color-bad)' : dash.colors[0]));
  g.append('text').attr('x', (d) => m.l + x(d.valor) + 6).attr('y', rh / 2).attr('dy', '.35em').text((d) => FR.brl(d.valor));
  const tip = FR.tip(el);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rh).style('fill', 'transparent')
    .on('mousemove', (ev, d) => FR.showTip(el, tip, [['', d.faixa], ['Saldo', 'R$ ' + FR.brlFull(d.valor)], ['Títulos', FR.int(d.titulos)]], ev)).on('mouseleave', () => { tip.hidden = true; });
  el.querySelectorAll('svg,p').forEach((s) => s.remove());
  el.prepend(svg.node());
});

function frHBar(el, single) {
  const st = dash.data(el.dataset.source);
  if (!FR.status(el, st)) return;
  const rows = st.data, lab = el.dataset.label, vk = el.dataset.value || 'vencido';
  if (!rows.length) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'nt'; p.textContent = 'Nenhum valor para os filtros escolhidos.'; el.appendChild(p); return; }
  const W = Math.max(280, el.clientWidth), rh = 26;
  const lw = Math.min(170, Math.max(80, W * 0.32));
  const m = {t: 4, r: single ? 80 : 124, l: lw};
  const H = rows.length * rh + m.t;
  const maxv = d3.max(rows, (d) => (single ? d[vk] : Math.max(d.aberto, d[vk]))) || 1;
  const x = d3.scaleLinear().domain([0, maxv]).range([0, W - m.l - m.r]);
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', el.closest('.fr-card').querySelector('h2').textContent);
  const g = svg.selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${m.t + i * rh})`);
  g.append('text').attr('x', m.l - 8).attr('y', rh / 2).attr('dy', '.35em').attr('text-anchor', 'end')
    .text((d) => { const s = String(d[lab]); const n = Math.floor((lw - 10) / 6.5); return s.length > n ? s.slice(0, n - 1) + '…' : s; });
  if (!single) g.append('rect').attr('x', m.l).attr('y', 4).attr('height', rh - 8).attr('width', (d) => Math.max(1, x(d.aberto))).attr('rx', 2).style('fill', 'var(--cds-chart-muted)');
  g.append('rect').attr('x', m.l).attr('y', 4).attr('height', rh - 8).attr('width', (d) => Math.max(1, x(d[vk]))).attr('rx', 2).style('fill', single ? dash.colors[0] : 'var(--color-bad)');
  g.append('text').attr('x', (d) => m.l + x(single ? d[vk] : Math.max(d.aberto, d[vk])) + 6).attr('y', rh / 2).attr('dy', '.35em')
    .text((d) => FR.brl(d[vk]) + (d.inad_pct != null ? ' · ' + FR.pct(d.inad_pct) : ''));
  const tip = FR.tip(el);
  g.append('rect').attr('x', 0).attr('width', W).attr('height', rh).style('fill', 'transparent')
    .on('mousemove', (ev, d) => {
      const t = [['', d[lab]]];
      if (!single) t.push(['Em aberto', 'R$ ' + FR.brlFull(d.aberto)]);
      t.push([single ? 'Pago' : 'Vencido', 'R$ ' + FR.brlFull(d[vk])]);
      if (d.inad_pct != null) t.push(['% inadimplência', FR.pct(d.inad_pct)]);
      FR.showTip(el, tip, t, ev);
    }).on('mouseleave', () => { tip.hidden = true; });
  el.querySelectorAll('svg,p').forEach((s) => s.remove());
  el.prepend(svg.node());
}
dash.draw('hb', (el) => frHBar(el, false));
dash.draw('hb1', (el) => frHBar(el, true));

dash.draw('t_cli', (tb) => {
  const st = dash.data('rec_cli');
  tb.replaceChildren();
  if (st.status !== 'ok') { const tr = tb.insertRow(), td = tr.insertCell(); td.colSpan = 6; td.textContent = st.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
  if (!st.data.length) { const tr = tb.insertRow(), td = tr.insertCell(); td.colSpan = 6; td.textContent = 'Nenhum cliente com saldo vencido para os filtros escolhidos.'; return; }
  for (const r of st.data) {
    const tr = tb.insertRow();
    [[r.cliente], [r.uf], [r.vendedor], [FR.int(r.titulos), 'n'], [FR.int(r.maior_atraso), 'n'], [FR.brlFull(r.vencido), 'n']].forEach(([v, c]) => { const td = tr.insertCell(); td.textContent = v; if (c) td.className = c; });
  }
});

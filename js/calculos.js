
// ---------- cálculos ----------
dash.calc('data_base', {inputs: ['receber'], title: 'Data-base', description: 'Maior data de emissão encontrada no contas a receber (data da extração).',
  fn: (receber) => receber.reduce((m, r) => (r.emissao > m ? r.emissao : m), '')});

dash.calc('rec_f', {inputs: ['receber'], title: 'Receber filtrado', description: 'Títulos a receber com os filtros de vendedor, gerente, cobrador, usuário, região, UF e carteira aplicados.',
  fn: (receber) => {
    const p = dash.params();
    const keys = ['vendedor', 'gerente', 'cobrador', 'usuario_cobranca', 'regiao', 'uf', 'carteira'];
    return receber.filter((r) => keys.every((k) => !p[k] || r[k] === p[k]))
      .map((r) => ({...r, valor: +r.valor, saldo: +r.saldo, recebido: +r.recebido, juros_multa: +r.juros_multa}));
  }});

dash.calc('pag_f', {inputs: ['pagar'], title: 'Pagar filtrado', description: 'Títulos a pagar com o filtro de filial aplicado.',
  fn: (pagar) => {
    const p = dash.params();
    return pagar.filter((r) => !p.filial || r.filial === p.filial).map((r) => ({...r, valor: +r.valor, saldo: +r.saldo, pago: +r.pago}));
  }});

dash.calc('rec_kpi', {inputs: ['rec_f', 'data_base'], title: 'Indicadores do receber', description: 'Carteira, vencido, % inadimplência, PMR, prazo concedido, atraso médio e recebido no período.',
  fn: (rec, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses); const ini = d.toISOString().slice(0, 10);
    const dias = (a, b) => (Date.parse(a) - Date.parse(b)) / 864e5;
    const d30 = new Date(Date.parse(base) - 30 * 864e5).toISOString().slice(0, 10);
    let aberto = 0, vencido = 0, v30 = 0, nv = 0, receb = 0, jm = 0, wp = 0, wa = 0, pc = 0, pcw = 0;
    const cli = new Set();
    for (const r of rec) {
      if (r.saldo > 0.009) {
        aberto += r.saldo;
        if (r.vencimento < base) { vencido += r.saldo; nv++; cli.add(r.cliente); if (r.vencimento < d30) v30 += r.saldo; }
      }
      if (r.baixa && r.baixa > ini && r.baixa <= base && r.recebido > 0) {
        receb += r.recebido; jm += r.juros_multa; wp += dias(r.baixa, r.emissao) * r.recebido; wa += dias(r.baixa, r.vencimento) * r.recebido;
      }
      if (r.emissao > ini && r.emissao <= base) { pc += dias(r.vencimento, r.emissao) * r.valor; pcw += r.valor; }
    }
    const rd = (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n;
    return [{aberto: rd(aberto, 2), vencido: rd(vencido, 2), inad_pct: aberto ? rd(vencido / aberto * 100, 1) : 0, vencido_30: rd(v30, 2),
      titulos_vencidos: nv, clientes_inad: cli.size, recebido: rd(receb, 2), juros_multa: rd(jm, 2),
      pmr: receb ? rd(wp / receb) : 0, atraso_medio: receb ? rd(wa / receb) : 0, prazo_concedido: pcw ? rd(pc / pcw) : 0}];
  }});

dash.calc('rec_aging', {inputs: ['rec_f', 'data_base'], title: 'Aging do receber', description: 'Saldo em aberto por faixa de dias até ou desde o vencimento.',
  fn: (rec, base) => {
    const fx = [['Vencido +180', -1e9, -181], ['Vencido 91–180', -180, -91], ['Vencido 61–90', -90, -61], ['Vencido 31–60', -60, -31], ['Vencido 1–30', -30, -1],
      ['A vencer 0–30', 0, 30], ['A vencer 31–60', 31, 60], ['A vencer 61–90', 61, 90], ['A vencer +90', 91, 1e9]];
    const out = fx.map(([faixa], i) => ({faixa, ordem: i, valor: 0, titulos: 0, vencido: faixa.startsWith('Vencido')}));
    for (const r of rec) {
      if (r.saldo <= 0.009) continue;
      const dd = Math.round((Date.parse(r.vencimento) - Date.parse(base)) / 864e5);
      const i = fx.findIndex(([, a, b]) => dd >= a && dd <= b);
      if (i >= 0) { out[i].valor += r.saldo; out[i].titulos++; }
    }
    out.forEach((o) => { o.valor = Math.round(o.valor * 100) / 100; });
    return out;
  }});

dash.calc('rec_safra', {inputs: ['rec_f', 'data_base'], title: 'Inadimplência por mês de vencimento', description: 'Para cada mês de vencimento do período: pago em dia, pago com atraso, em aberto e % em aberto.',
  fn: (rec, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses + 1); const ini = d.toISOString().slice(0, 7);
    const m = new Map();
    for (const r of rec) {
      const k = r.vencimento.slice(0, 7);
      if (k < ini || r.vencimento > base) continue;
      const o = m.get(k) || {mes: k, valor: 0, em_dia: 0, em_atraso: 0, aberto: 0};
      o.valor += r.valor; o.aberto += r.saldo;
      if (r.recebido > 0) { if (r.baixa && r.baixa <= r.vencimento) o.em_dia += r.recebido; else o.em_atraso += r.recebido; }
      m.set(k, o);
    }
    return [...m.values()].sort((a, b) => d3.ascending(a.mes, b.mes)).map((o) => ({mes: o.mes, valor: Math.round(o.valor), em_dia: Math.round(o.em_dia), em_atraso: Math.round(o.em_atraso), aberto: Math.round(o.aberto), inad_pct: o.valor ? Math.round(o.aberto / o.valor * 1000) / 10 : 0}));
  }});

dash.calc('rec_mes', {inputs: ['rec_f', 'data_base'], title: 'Recebimentos por mês', description: 'Valor recebido e PMR por mês de baixa no período.',
  fn: (rec, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses + 1); const ini = d.toISOString().slice(0, 7);
    const m = new Map();
    for (const r of rec) {
      if (!r.baixa || r.recebido <= 0 || r.baixa > base || r.baixa.slice(0, 7) < ini) continue;
      const k = r.baixa.slice(0, 7); const o = m.get(k) || {mes: k, recebido: 0, w: 0};
      o.recebido += r.recebido; o.w += (Date.parse(r.baixa) - Date.parse(r.emissao)) / 864e5 * r.recebido; m.set(k, o);
    }
    return [...m.values()].sort((a, b) => d3.ascending(a.mes, b.mes)).map((o) => ({mes: o.mes, valor: Math.round(o.recebido), dias: Math.round(o.w / o.recebido)}));
  }});

dash.calc('rec_vend', {inputs: ['rec_f', 'data_base'], title: 'Vencido por vendedor', description: '15 vendedores com maior saldo vencido, com carteira em aberto e % inadimplência.',
  fn: (rec, base) => {
    const m = d3.rollup(rec.filter((r) => r.saldo > 0.009), (v) => ({aberto: d3.sum(v, (r) => r.saldo), vencido: d3.sum(v, (r) => (r.vencimento < base ? r.saldo : 0))}), (r) => r.vendedor);
    return [...m].map(([vendedor, o]) => ({vendedor, aberto: Math.round(o.aberto), vencido: Math.round(o.vencido), inad_pct: o.aberto ? Math.round(o.vencido / o.aberto * 1000) / 10 : 0}))
      .sort((a, b) => b.vencido - a.vencido).slice(0, 15);
  }});

dash.calc('rec_cob', {inputs: ['rec_f', 'data_base'], title: 'Vencido por cobrador', description: 'Carteira e vencido por portador (banco ou cobrança terceirizada).',
  fn: (rec, base) => {
    const m = d3.rollup(rec.filter((r) => r.saldo > 0.009), (v) => ({aberto: d3.sum(v, (r) => r.saldo), vencido: d3.sum(v, (r) => (r.vencimento < base ? r.saldo : 0))}), (r) => r.cobrador);
    return [...m].map(([cobrador, o]) => ({cobrador, aberto: Math.round(o.aberto), vencido: Math.round(o.vencido), inad_pct: o.aberto ? Math.round(o.vencido / o.aberto * 1000) / 10 : 0}))
      .sort((a, b) => b.vencido - a.vencido);
  }});

dash.calc('rec_reg', {inputs: ['rec_f', 'data_base'], title: 'Vencido por região', description: 'Carteira e vencido por região do cliente (UF do cadastro SA1).',
  fn: (rec, base) => {
    const m = d3.rollup(rec.filter((r) => r.saldo > 0.009), (v) => ({aberto: d3.sum(v, (r) => r.saldo), vencido: d3.sum(v, (r) => (r.vencimento < base ? r.saldo : 0))}), (r) => r.regiao);
    return [...m].map(([regiao, o]) => ({regiao, aberto: Math.round(o.aberto), vencido: Math.round(o.vencido), inad_pct: o.aberto ? Math.round(o.vencido / o.aberto * 1000) / 10 : 0}))
      .sort((a, b) => b.vencido - a.vencido);
  }});

dash.calc('rec_cli', {inputs: ['rec_f', 'data_base'], title: 'Maiores clientes inadimplentes', description: '20 clientes com maior saldo vencido, quantidade de títulos e maior atraso.',
  fn: (rec, base) => {
    const v = rec.filter((r) => r.saldo > 0.009 && r.vencimento < base);
    const m = d3.rollup(v, (g) => ({uf: g[0].uf, vendedor: g[0].vendedor, titulos: g.length, vencido: d3.sum(g, (r) => r.saldo),
      maior_atraso: d3.max(g, (r) => Math.round((Date.parse(base) - Date.parse(r.vencimento)) / 864e5))}), (r) => r.cliente);
    return [...m].map(([cliente, o]) => ({cliente, ...o, vencido: Math.round(o.vencido * 100) / 100})).sort((a, b) => b.vencido - a.vencido).slice(0, 20);
  }});

dash.calc('pag_kpi', {inputs: ['pag_f', 'data_base'], title: 'Indicadores do pagar', description: 'Em aberto, vencido, a vencer em 7 e 30 dias, pago no período, PMP e % pago até o vencimento.',
  fn: (pag, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses); const ini = d.toISOString().slice(0, 10);
    const ate = (n) => new Date(Date.parse(base) + n * 864e5).toISOString().slice(0, 10);
    const a7 = ate(7), a30 = ate(30);
    let aberto = 0, vencido = 0, nv = 0, v7 = 0, v30 = 0, pago = 0, w = 0, emdia = 0;
    for (const r of pag) {
      if (r.saldo > 0.009) {
        aberto += r.saldo;
        if (r.vencimento < base) { vencido += r.saldo; nv++; } else { if (r.vencimento <= a7) v7 += r.saldo; if (r.vencimento <= a30) v30 += r.saldo; }
      }
      if (r.baixa && r.baixa > ini && r.baixa <= base && r.pago > 0) {
        pago += r.pago; w += (Date.parse(r.baixa) - Date.parse(r.emissao)) / 864e5 * r.pago; if (r.baixa <= r.vencimento) emdia += r.pago;
      }
    }
    const rd = (x, n = 0) => Math.round(x * 10 ** n) / 10 ** n;
    return [{aberto: rd(aberto, 2), vencido: rd(vencido, 2), titulos_vencidos: nv, vence_7: rd(v7, 2), vence_30: rd(v30, 2), pago: rd(pago, 2),
      pmp: pago ? rd(w / pago) : 0, pct_em_dia: pago ? rd(emdia / pago * 100, 1) : 0}];
  }});

dash.calc('pag_agenda', {inputs: ['pag_f', 'data_base'], title: 'Agenda de pagamentos', description: 'Saldo a pagar vencido e por semana de vencimento nas próximas 8 semanas.',
  fn: (pag, base) => {
    const b = Date.parse(base);
    const out = [{periodo: 'Vencido', ordem: 0, valor: 0}];
    for (let i = 0; i < 8; i++) { const a = new Date(b + i * 7 * 864e5), z = new Date(b + (i * 7 + 6) * 864e5);
      out.push({periodo: d3.utcFormat('%d/%m')(a) + '–' + d3.utcFormat('%d/%m')(z), ordem: i + 1, valor: 0}); }
    for (const r of pag) {
      if (r.saldo <= 0.009) continue;
      const dd = Math.floor((Date.parse(r.vencimento) - b) / 864e5);
      if (dd < 0) out[0].valor += r.saldo; else if (dd < 56) out[1 + Math.floor(dd / 7)].valor += r.saldo;
    }
    out.forEach((o) => { o.valor = Math.round(o.valor); });
    return out;
  }});

dash.calc('pag_mes', {inputs: ['pag_f', 'data_base'], title: 'Pagamentos por mês', description: 'Valor pago e PMP por mês de baixa no período.',
  fn: (pag, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses + 1); const ini = d.toISOString().slice(0, 7);
    const m = new Map();
    for (const r of pag) {
      if (!r.baixa || r.pago <= 0 || r.baixa > base || r.baixa.slice(0, 7) < ini) continue;
      const k = r.baixa.slice(0, 7); const o = m.get(k) || {mes: k, pago: 0, w: 0};
      o.pago += r.pago; o.w += (Date.parse(r.baixa) - Date.parse(r.emissao)) / 864e5 * r.pago; m.set(k, o);
    }
    return [...m.values()].sort((a, b) => d3.ascending(a.mes, b.mes)).map((o) => ({mes: o.mes, valor: Math.round(o.pago), dias: Math.round(o.w / o.pago)}));
  }});

dash.calc('pag_forn', {inputs: ['pag_f', 'data_base'], title: 'Maiores fornecedores em aberto', description: '12 fornecedores com maior saldo em aberto, com a parte vencida.',
  fn: (pag, base) => {
    const m = d3.rollup(pag.filter((r) => r.saldo > 0.009), (v) => ({aberto: d3.sum(v, (r) => r.saldo), vencido: d3.sum(v, (r) => (r.vencimento < base ? r.saldo : 0))}), (r) => r.fornecedor);
    return [...m].map(([fornecedor, o]) => ({fornecedor, aberto: Math.round(o.aberto), vencido: Math.round(o.vencido)})).sort((a, b) => b.aberto - a.aberto).slice(0, 12);
  }});

dash.calc('pag_nat', {inputs: ['pag_f', 'data_base'], title: 'Pagamentos por natureza', description: '10 naturezas financeiras com maior valor pago no período.',
  fn: (pag, base) => {
    const meses = +(dash.params().periodo || 12);
    const d = new Date(base + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - meses); const ini = d.toISOString().slice(0, 10);
    const m = d3.rollup(pag.filter((r) => r.baixa && r.baixa > ini && r.baixa <= base && r.pago > 0), (v) => d3.sum(v, (r) => r.pago), (r) => r.natureza);
    return [...m].map(([natureza, pago]) => ({natureza, pago: Math.round(pago)})).sort((a, b) => b.pago - a.pago).slice(0, 10);
  }});

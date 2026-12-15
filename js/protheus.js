// Leitura das exportações do Protheus (Consulta Genérica, CSV ";" em Windows-1252)
// e montagem das bases "receber" (SE1) e "pagar" (SE2).
(function () {
  // ===== Configuração — ajuste aqui =====
  const FILIAIS = {'050101': 'TID', '060101': 'APS', '070101': 'NS', '080101': 'SHELBY', '090101': 'GD'};
  const TIPOS_RECEBER = ['NF', 'FT', 'CH', 'DP', 'RC'];          // fora: NCC, RA, abatimentos
  const TIPOS_PAGAR = ['NF', 'RC', 'TX', 'ISS', 'INS', 'DP', 'FT']; // fora: PA, NDF, PR
  const PAGAR_DESDE = '2025-01-01';                                // títulos baixados antes disso são ignorados
  const REGIAO = {SC: 'Sul', PR: 'Sul', RS: 'Sul', SP: 'Sudeste', RJ: 'Sudeste', MG: 'Sudeste', ES: 'Sudeste',
    DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste',
    AC: 'Norte', AM: 'Norte', AP: 'Norte', PA: 'Norte', RO: 'Norte', RR: 'Norte', TO: 'Norte',
    BA: 'Nordeste', SE: 'Nordeste', AL: 'Nordeste', PE: 'Nordeste', PB: 'Nordeste', RN: 'Nordeste', CE: 'Nordeste', PI: 'Nordeste', MA: 'Nordeste'};
  // ======================================

  function parse(text) {
    // pula as 2 primeiras linhas (nome da tabela + linha em branco)
    let i = 0; for (let n = 0; n < 2; n++) { i = text.indexOf('\n', i) + 1; }
    const rows = []; let row = [], cell = '', q = false;
    for (; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ';') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); if (row.length > 1) rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); if (row.length > 1) rows.push(row); }
    const head = rows.shift() || [];
    return {head, rows, col: (name) => head.indexOf(name)};
  }
  const num = (s) => { const v = parseFloat(String(s || '').replace(/\./g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
  const dt = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
  const r2 = (v) => Math.round(v * 100) / 100;
  const map = (t, k, v) => { const m = new Map(); if (!t) return m; const a = k.map(t.col), b = t.col(v); t.rows.forEach((r) => m.set(a.map((x) => (r[x] || '').trim()).join('|'), (r[b] || '').trim())); return m; };
  const tit = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());

  function montar(T) {
    const sed = new Map(); if (T.SED) { const c = T.SED.col('Codigo'), d = T.SED.col('Descricao'); T.SED.rows.forEach((r) => sed.set(r[c].replace(/"/g, '').trim(), r[d].replace(/"/g, '').trim())); }
    const vend = map(T.SA3, ['Codigo'], 'Nome Reduzid'), ger = map(T.SA3, ['Codigo'], 'Gerente');
    const uf = map(T.SA1, ['Codigo', 'Loja'], 'Estado');
    const cart = map(T.FRV, ['Código'], 'Descrição');
    const bco = map(T.SA6, ['Codigo', 'Nro Conta'], 'Nome Red.Bco'), bco2 = map(T.SA6, ['Codigo', 'Nro Conta'], 'Nome Banco');

    const receber = [];
    if (T.SE1) {
      const c = (n) => T.SE1.col(n);
      const C = {tipo: c('Tipo'), pre: c('Prefixo'), num: c('No. Titulo'), par: c('Parcela'), cli: c('Cliente'), loja: c('Loja'), nome: c('Nome Cliente'),
        v1: c('Vendedor 1'), por: c('Portador'), cta: c('Num da Conta'), usu: c('Usu. Cobran.'), sit: c('Situacao'), em: c('DT Emissao'),
        ve: c('Vencto real'), bx: c('DT Baixa'), val: c('Vlr.Titulo'), sal: c('Saldo'), ju: c('Juros'), mu: c('Multa')};
      for (const r of T.SE1.rows) {
        const tipo = (r[C.tipo] || '').trim(); if (!TIPOS_RECEBER.includes(tipo)) continue;
        const u = uf.get(r[C.cli] + '|' + r[C.loja]) || 'ND', v = (r[C.v1] || '').trim();
        const por = (r[C.por] || '').trim(), cta = (r[C.cta] || '').trim();
        const valor = r2(num(r[C.val])), saldo = r2(num(r[C.sal])), recebido = r2(Math.max(0, valor - saldo));
        receber.push({
          titulo: [r[C.pre].trim(), r[C.num], r[C.par].trim(), tipo].filter(Boolean).join('-'),
          cliente: (r[C.nome] || '').trim(), uf: u, regiao: REGIAO[u] || 'Não informada',
          vendedor: vend.get(v) || 'Sem vendedor', gerente: vend.get(ger.get(v)) || 'Sem gerente',
          cobrador: por ? (bco.get(por + '|' + cta) || bco2.get(por + '|' + cta) || por + ' ' + cta) : 'Carteira (sem portador)',
          usuario_cobranca: (r[C.usu] || '').trim() || 'Sem acionamento', carteira: cart.get((r[C.sit] || '').trim()) || r[C.sit], tipo,
          emissao: dt(r[C.em]), vencimento: dt(r[C.ve]), baixa: saldo > 0.009 && recebido <= 0 ? '' : dt(r[C.bx]),
          valor, saldo, recebido, juros_multa: r2(num(r[C.ju]) + num(r[C.mu]))
        });
      }
    }
    const pagar = [];
    if (T.SE2) {
      const c = (n) => T.SE2.col(n);
      const C = {fil: c('Filial'), tipo: c('Tipo'), forn: c('Nome Fornece'), nat: c('Natureza'), em: c('DT Emissao'), ve: c('Vencto Real'), bx: c('DT Baixa'), val: c('Vlr.Titulo'), sal: c('Saldo')};
      for (const r of T.SE2.rows) {
        const tipo = (r[C.tipo] || '').trim(); if (!TIPOS_PAGAR.includes(tipo)) continue;
        const valor = r2(num(r[C.val])), saldo = r2(num(r[C.sal])), pago = r2(Math.max(0, valor - saldo));
        const emissao = dt(r[C.em]); if (emissao < PAGAR_DESDE && saldo <= 0.009) continue;
        const n = (r[C.nat] || '').trim();
        pagar.push({filial: FILIAIS[r[C.fil]] || r[C.fil], fornecedor: (r[C.forn] || '').trim(), natureza: n ? tit(sed.get(n) || n) : 'Sem natureza', tipo,
          emissao, vencimento: dt(r[C.ve]), baixa: saldo > 0.009 && pago <= 0 ? '' : dt(r[C.bx]), valor, saldo, pago});
      }
    }
    return {receber, pagar};
  }

  const status = (t) => { const el = document.getElementById('carga-status'); if (el) el.textContent = t; };
  const input = document.getElementById('arquivos');
  if (input) input.addEventListener('change', async () => {
    const T = {};
    for (const f of input.files) {
      const m = /(SE1|SE2|SA1|SA3|SA6|FRV|SED)[_.]/i.exec(f.name); if (!m) continue;
      status('Lendo ' + f.name + '…'); await new Promise((r) => setTimeout(r));
      T[m[1].toUpperCase()] = parse(new TextDecoder('windows-1252').decode(await f.arrayBuffer()));
    }
    if (!T.SE1 && !T.SE2) { status('Selecione ao menos o SE1 e o SE2.'); return; }
    status('Montando as bases…'); await new Promise((r) => setTimeout(r));
    const b = montar(T);
    dash.setSource('receber', {status: T.SE1 ? 'ok' : 'error', data: b.receber, message: 'SE1 não carregado'});
    dash.setSource('pagar', {status: T.SE2 ? 'ok' : 'error', data: b.pagar, message: 'SE2 não carregado'});
    const falta = ['SE1', 'SE2', 'SA1', 'SA3', 'SA6', 'FRV', 'SED'].filter((k) => !T[k]);
    status(`${b.receber.length.toLocaleString('pt-BR')} títulos a receber e ${b.pagar.length.toLocaleString('pt-BR')} a pagar carregados.` + (falta.length ? ' Sem: ' + falta.join(', ') + '.' : ''));
    document.body.classList.add('fr-carregado');
    const bx = document.getElementById('baixar-bases'); if (bx) { bx.hidden = false; bx.onclick = () => { baixar('receber.csv', b.receber); baixar('pagar.csv', b.pagar); }; }
  });

  // Gera CSV (vírgula, UTF-8) no formato das tabelas do Supabase
  function baixar(nome, rows) {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const esc = (v) => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const txt = [cols.join(','), ...rows.map((r) => cols.map((c) => (r[c] === '' && /emissao|vencimento|baixa/.test(c) ? '' : esc(r[c]))).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], {type: 'text/csv'})); a.download = nome; a.click();
  }
})();

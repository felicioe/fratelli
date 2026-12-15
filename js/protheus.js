// Leitura das exportações do Protheus (Consulta Genérica: CSV ";" em Windows-1252)
// e montagem das bases "receber" (SE1) e "pagar" (SE2), no mesmo formato das tabelas do Supabase.
window.Protheus = (function () {
  // ===== Configuração =====
  const TIPOS_RECEBER = ['NF', 'FT', 'CH', 'DP', 'RC', 'CC'];          // fora: NCC, RA e abatimentos
  const TIPOS_PAGAR = ['NF', 'RC', 'TX', 'ISS', 'INS', 'DP', 'FT'];   // fora: PA, NDF e PR (provisório)
  const PAGAR_DESDE = '2025-01-01';                                   // títulos quitados antes disso ficam fora
  const REGIAO = {SC: 'Sul', PR: 'Sul', RS: 'Sul', SP: 'Sudeste', RJ: 'Sudeste', MG: 'Sudeste', ES: 'Sudeste',
    DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste',
    AC: 'Norte', AM: 'Norte', AP: 'Norte', PA: 'Norte', RO: 'Norte', RR: 'Norte', TO: 'Norte',
    BA: 'Nordeste', SE: 'Nordeste', AL: 'Nordeste', PE: 'Nordeste', PB: 'Nordeste', RN: 'Nordeste', CE: 'Nordeste', PI: 'Nordeste', MA: 'Nordeste'};
  const TABELAS = ['SE1', 'SE2', 'SA1', 'SA2', 'SA3', 'SA6', 'FRV', 'SED'];
  // =========================

  function parse(text) {
    const first = text.slice(0, 200).split(/\r?\n/)[0].replace(/"/g, '').trim();
    let i = 0; for (let n = 0; n < 2; n++) i = text.indexOf('\n', i) + 1;   // nome da tabela + linha em branco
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
    return {tabela: first, head, rows, col: (name) => head.indexOf(name)};
  }
  const num = (s) => { const v = parseFloat(String(s || '').replace(/\./g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
  const dt = (s) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((s || '').trim()); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
  const r2 = (v) => Math.round(v * 100) / 100;
  const dig = (s) => String(s || '').replace(/\D/g, '');
  const tit = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
  const map = (t, k, v) => { const m = new Map(); if (!t) return m; const a = k.map(t.col), b = t.col(v); if (b < 0) return m; t.rows.forEach((r) => { const key = a.map((x) => (r[x] || '').trim()).join('|'); if (!m.has(key)) m.set(key, (r[b] || '').trim()); }); return m; };
  const deleted = (t) => { const c = t.col('D_E_L_E_T_'); return c < 0 ? () => false : (r) => (r[c] || '').trim() === '*'; };

  function montar(T) {
    const avisos = [];
    const sed = new Map(); if (T.SED) { const c = T.SED.col('Codigo'), d = T.SED.col('Descricao'); T.SED.rows.forEach((r) => sed.set(r[c].replace(/"/g, '').trim(), r[d].replace(/"/g, '').trim())); }
    const vend = map(T.SA3, ['Codigo'], 'Nome Reduzid'), ger = map(T.SA3, ['Codigo'], 'Gerente');
    const ufCli = map(T.SA1, ['Codigo', 'Loja'], 'Estado'), docCli = map(T.SA1, ['Codigo', 'Loja'], 'CNPJ/CPF');
    const docFor = map(T.SA2, ['Codigo', 'Loja'], 'CNPJ/CPF');
    const cart = map(T.FRV, ['Código'], 'Descrição');
    const bco = map(T.SA6, ['Filial', 'Codigo', 'Nro Conta'], 'Nome Red.Bco'), bco2 = map(T.SA6, ['Filial', 'Codigo', 'Nro Conta'], 'Nome Banco');

    const receber = [];
    if (T.SE1) {
      const c = (n) => T.SE1.col(n), del = deleted(T.SE1);
      const C = {fil: c('Filial'), tipo: c('Tipo'), pre: c('Prefixo'), num: c('No. Titulo'), par: c('Parcela'), cli: c('Cliente'), loja: c('Loja'), nome: c('Nome Cliente'),
        v1: c('Vendedor 1'), por: c('Portador'), cta: c('Num da Conta'), usu: c('Usu. Cobran.'), sit: c('Situacao'), em: c('DT Emissao'),
        ve: c('Vencto real'), bx: c('DT Baixa'), val: c('Vlr.Titulo'), sal: c('Saldo'), ju: c('Juros'), mu: c('Multa')};
      const vistos = new Set(); let dup = 0, apag = 0;
      for (const r of T.SE1.rows) {
        if (del(r)) { apag++; continue; }
        const tipo = (r[C.tipo] || '').trim(); if (!TIPOS_RECEBER.includes(tipo)) continue;
        const fil = (r[C.fil] || '').trim(), cli = (r[C.cli] || '').trim() + '/' + (r[C.loja] || '').trim();
        const titulo = [(r[C.pre] || '').trim(), r[C.num], (r[C.par] || '').trim(), tipo].filter(Boolean).join('-');
        const chave = fil + '|' + titulo + '|' + cli; if (vistos.has(chave)) { dup++; continue; } vistos.add(chave);
        const kcli = cli.replace('/', '|'), u = ufCli.get(kcli) || 'ND', v = (r[C.v1] || '').trim();
        const por = (r[C.por] || '').trim(), cta = (r[C.cta] || '').trim();
        const valor = r2(num(r[C.val])), saldo = r2(num(r[C.sal])), recebido = r2(Math.max(0, valor - saldo));
        const sit = (r[C.sit] || '').trim();
        receber.push({
          filial: fil, titulo, cliente_cod: cli, cliente: (r[C.nome] || '').trim(), cnpj: dig(docCli.get(kcli)),
          uf: u, regiao: REGIAO[u] || 'Não informada',
          vendedor: vend.get(v) || 'Sem vendedor', gerente: vend.get(ger.get(v)) || 'Sem gerente',
          cobrador: por ? (bco.get(fil + '|' + por + '|' + cta) || bco2.get(fil + '|' + por + '|' + cta) || por + ' ' + cta) : 'Carteira (sem portador)',
          usuario_cobranca: (r[C.usu] || '').trim() || 'Sem acionamento', situacao: sit, carteira: tit(cart.get(sit) || sit), tipo,
          emissao: dt(r[C.em]), vencimento: dt(r[C.ve]), baixa: saldo > 0.009 && recebido <= 0 ? '' : dt(r[C.bx]),
          valor, saldo, recebido, juros_multa: r2(num(r[C.ju]) + num(r[C.mu]))
        });
      }
      if (dup) avisos.push(dup + ' linha(s) repetida(s) na SE1 foram contadas uma única vez.');
      if (apag) avisos.push(apag + ' título(s) apagados (D_E_L_E_T_) ignorados na SE1.');
    }
    const pagar = [];
    if (T.SE2) {
      const c = (n) => T.SE2.col(n), del = deleted(T.SE2);
      const C = {fil: c('Filial'), tipo: c('Tipo'), pre: c('Prefixo'), num: c('No. Titulo'), par: c('Parcela'), forn: c('Fornecedor'), loja: c('Loja'), nome: c('Nome Fornece'),
        nat: c('Natureza'), em: c('DT Emissao'), ve: c('Vencto Real'), bx: c('DT Baixa'), val: c('Vlr.Titulo'), sal: c('Saldo')};
      for (const r of T.SE2.rows) {
        if (del(r)) continue;
        const tipo = (r[C.tipo] || '').trim(); if (!TIPOS_PAGAR.includes(tipo)) continue;
        const valor = r2(num(r[C.val])), saldo = r2(num(r[C.sal])), pago = r2(Math.max(0, valor - saldo));
        const emissao = dt(r[C.em]); if (emissao < PAGAR_DESDE && saldo <= 0.009) continue;
        const n = (r[C.nat] || '').trim(), fk = (r[C.forn] || '').trim() + '|' + (r[C.loja] || '').trim();
        pagar.push({filial: (r[C.fil] || '').trim(), titulo: [(r[C.pre] || '').trim(), r[C.num], (r[C.par] || '').trim(), tipo].filter(Boolean).join('-'),
          fornecedor_cod: fk.replace('|', '/'), fornecedor: (r[C.nome] || '').trim(), cnpj: dig(docFor.get(fk)),
          natureza: n ? tit(sed.get(n) || n) : 'Sem natureza', tipo,
          emissao, vencimento: dt(r[C.ve]), baixa: saldo > 0.009 && pago <= 0 ? '' : dt(r[C.bx]), valor, saldo, pago});
      }
    }
    if (!T.SA1) avisos.push('SA1 não enviada: sem CNPJ dos clientes, o filtro intragrupo não reconhece clientes do grupo.');
    if (!T.SA2) avisos.push('SA2 não enviada: sem CNPJ dos fornecedores, o filtro intragrupo não reconhece fornecedores do grupo.');
    return {receber, pagar, avisos};
  }

  async function lerArquivos(files, status) {
    const T = {}, ignorados = [];
    for (const f of files) {
      const buf = await f.arrayBuffer(), u8 = new Uint8Array(buf);
      const text = new TextDecoder(u8[0] === 0xEF && u8[1] === 0xBB ? 'utf-8' : 'windows-1252').decode(buf);
      const head = text.slice(0, 40).split(/\r?\n/)[0].replace(/["﻿]/g, '').trim().toUpperCase();
      const nome = TABELAS.includes(head) ? head : (/(SE1|SE2|SA1|SA2|SA3|SA6|FRV|SED)[_.]/i.exec(f.name) || [])[1];
      if (!nome) { ignorados.push(f.name); continue; }
      status && status('Lendo ' + nome + ' (' + Math.round(f.size / 1048576) + ' MB)…');
      await new Promise((r) => setTimeout(r, 15));
      T[nome.toUpperCase()] = parse(text);
    }
    return {T, ignorados};
  }
  return {parse, montar, lerArquivos, TABELAS};
})();

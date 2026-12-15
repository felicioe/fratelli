/* Painel Financeiro Fratelli — Contas a Receber e a Pagar
   Fonte: Supabase (tabelas receber, pagar, empresas_grupo, cobranca, cargas) ou CSV do Protheus lido no navegador. */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const BRL = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0});
const BRL2 = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});
const money = (v) => BRL.format(v || 0), money2 = (v) => BRL2.format(v || 0);
const short = (v) => { const a = Math.abs(v); return a >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', {maximumFractionDigits: 2}) + ' mi' : a >= 1e3 ? (v / 1e3).toLocaleString('pt-BR', {maximumFractionDigits: 0}) + ' mil' : Math.round(v).toLocaleString('pt-BR'); };
const num = (n) => new Intl.NumberFormat('pt-BR').format(n || 0);
const pct = (a, b) => (b ? (a / b * 100).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%' : '—');
const d1 = (n) => (Number.isFinite(n) ? n.toLocaleString('pt-BR', {maximumFractionDigits: 0}) : '—');
const fdate = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '—');
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const fmes = (m) => MES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const dayNum = (iso) => (iso ? Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5 : NaN);
const isoOf = (dn) => new Date(dn * 864e5).toISOString().slice(0, 10);
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const addMonths = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

const FAIXAS = ['A vencer +90', 'A vencer 61–90', 'A vencer 31–60', 'A vencer 0–30', 'Vencido 1–30', 'Vencido 31–60', 'Vencido 61–90', 'Vencido 91–180', 'Vencido 181–360', 'Vencido 361+'];
const faixaDe = (atraso) => atraso <= -91 ? 0 : atraso <= -61 ? 1 : atraso <= -31 ? 2 : atraso <= 0 ? 3 : atraso <= 30 ? 4 : atraso <= 60 ? 5 : atraso <= 90 ? 6 : atraso <= 180 ? 7 : atraso <= 360 ? 8 : 9;
const DESC = new Set(['2', '7']);
const FILIAIS_PADRAO = {'050101': 'TID', '060101': 'APS', '070101': 'NS', '080101': 'SHELBY', '090101': 'GD RENTAL'};
const STATUS = ['Sem contato', 'Contatado', 'Promessa de pagamento', 'Negociação / parcelamento', 'Pago (aguardando baixa)', 'Jurídico / protesto', 'Contestação'];
const MOTIVOS = ['Dificuldade financeira', 'Divergência comercial', 'Problema de entrega / devolução', 'Boleto não recebido / erro de cobrança', 'Aguarda compensação (RA/NCC)', 'Atraso operacional do cliente', 'Contestação / disputa', 'Cliente sem retorno', 'Risco de perda (jurídico)'];
const RESP = ['Crédito e Cobrança', 'Comercial / Representante', 'Financeiro', 'Jurídico', 'Controladoria'];

// ---------- estado ----------
let sb = null, user = null, modo = 'local';
let R = [], P = [], EMP = [], COB = {}, CARGAS = [], DB = '';
let GRAIZ = new Map(), FILNOME = {...FILIAIS_PADRAO};
let tab = 'geral', sort = {}, page = {titulos: 0}, pending = null;
const F = {emp: new Set(), intra: 'sem', contra: '', desc: 'sem', per: 12, vendedor: '', gerente: '', cobrador: '', regiao: '', uf: '', busca: ''};

// ---------- empresas do grupo ----------
function prepararGrupo() {
  GRAIZ = new Map(); FILNOME = {...FILIAIS_PADRAO};
  for (const e of EMP) {
    const raiz = String(e.raiz || e.cnpj || '').replace(/\D/g, '').slice(0, 8);
    if (raiz.length === 8 && !GRAIZ.has(raiz)) GRAIZ.set(raiz, e.apelido || e.razao_social || raiz);
    if (e.filial_protheus) FILNOME[e.filial_protheus] = e.apelido || e.razao_social;
  }
  const marca = (r) => { const d = String(r.cnpj || ''); r._grp = d.length === 14 ? (GRAIZ.get(d.slice(0, 8)) || '') : ''; r._emp = FILNOME[r.filial] || r.filial; };
  R.forEach((r) => { marca(r); r._desc = DESC.has(String(r.situacao)); r._q = (r.cliente + ' ' + r.cliente_cod + ' ' + r.titulo).toLowerCase(); });
  P.forEach((r) => { marca(r); r._q = (r.fornecedor + ' ' + r.fornecedor_cod + ' ' + r.titulo).toLowerCase(); });
}
const empNome = (f) => FILNOME[f] || f;

// ---------- filtros ----------
const intraOk = (r) => (F.intra === 'todos' || (F.intra === 'sem' ? !r._grp : !!r._grp)) && (!F.contra || r._grp === F.contra);
const empOk = (r) => !F.emp.size || F.emp.has(r.filial);
const buscaOk = (r) => !F.busca || r._q.includes(F.busca);
function recF(o = {}) {
  return R.filter((r) => empOk(r) && (o.anyIntra || intraOk(r)) && (o.anyDesc || F.desc === 'todos' || (F.desc === 'sem' ? !r._desc : r._desc)) &&
    (!F.vendedor || r.vendedor === F.vendedor) && (!F.gerente || r.gerente === F.gerente) && (!F.cobrador || r.cobrador === F.cobrador) &&
    (!F.regiao || r.regiao === F.regiao) && (!F.uf || r.uf === F.uf) && (o.noSearch || buscaOk(r)));
}
function pagF(o = {}) { return P.filter((r) => empOk(r) && (o.anyIntra || intraOk(r)) && (o.noSearch || buscaOk(r))); }
function periodoIni() { return addMonths(DB, -F.per); }

function montarFiltros() {
  const filiais = [...new Set([...R, ...P].map((r) => r.filial))].sort();
  for (const f of [...F.emp]) if (!filiais.includes(f)) F.emp.delete(f);
  $('fEmp').innerHTML = filiais.map((f) => '<label><input type="checkbox" value="' + esc(f) + '"' + (F.emp.has(f) ? ' checked' : '') + '> ' + esc(empNome(f)) + ' <span class="muted">(' + esc(f) + ')</span></label>').join('') +
    '<div class="acts"><button class="sec" type="button" data-emp="all">Todas</button><button class="sec" type="button" data-emp="none">Limpar</button></div>';
  $('fEmp').querySelectorAll('input').forEach((c) => c.onchange = () => { c.checked ? F.emp.add(c.value) : F.emp.delete(c.value); resumoEmp(); render(); });
  $('fEmp').querySelectorAll('[data-emp]').forEach((b) => b.onclick = () => { F.emp.clear(); if (b.dataset.emp === 'all') filiais.forEach((f) => F.emp.add(f)); montarFiltros(); render(); });
  resumoEmp();
  const opts = (id, key, vals, all) => { const cur = F[key]; $(id).innerHTML = '<option value="">' + all + '</option>' + vals.map((v) => '<option' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>').join(''); if (!vals.includes(cur)) F[key] = ''; };
  const uniq = (k, src = R) => [...new Set(src.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  opts('fContra', 'contra', [...new Set([...GRAIZ.values()])].sort(), 'Todas');
  opts('fVend', 'vendedor', uniq('vendedor'), 'Todos'); opts('fGer', 'gerente', uniq('gerente'), 'Todos');
  opts('fCob', 'cobrador', uniq('cobrador'), 'Todos'); opts('fReg', 'regiao', uniq('regiao'), 'Todas'); opts('fUf', 'uf', uniq('uf'), 'Todas');
  $('fIntra').value = F.intra; $('fDesc').value = F.desc; $('fPer').value = String(F.per);
}
function resumoEmp() { $('fEmpSum').textContent = !F.emp.size ? 'Todas' : [...F.emp].map(empNome).join(' + '); }

// ---------- cálculos ----------
function carteira(rows) {
  const base = dayNum(DB), o = {total: 0, venc: 0, n: 0, nv: 0, v30: 0, v90: 0, aging: FAIXAS.map(() => [0, 0]), cli: new Map()};
  for (const r of rows) {
    if (!(r.saldo > 0.009)) continue;
    const at = base - dayNum(r.vencimento), b = faixaDe(at);
    o.total += r.saldo; o.n++; o.aging[b][0]++; o.aging[b][1] += r.saldo;
    const k = r.filial + '|' + r.cliente_cod;
    const c = o.cli.get(k) || {k, filial: r.filial, cod: r.cliente_cod, nome: r.cliente, uf: r.uf, vendedor: r.vendedor, grp: r._grp, venc: 0, aVencer: 0, n: 0, max: 0};
    if (at > 0) { o.venc += r.saldo; o.nv++; if (at > 30) o.v30 += r.saldo; if (at > 90) o.v90 += r.saldo; c.venc += r.saldo; c.n++; if (at > c.max) c.max = at; } else c.aVencer += r.saldo;
    o.cli.set(k, c);
  }
  o.ranking = [...o.cli.values()].filter((c) => c.venc > 0).sort((a, b) => b.venc - a.venc);
  o.top20 = o.ranking.slice(0, 20).reduce((s, c) => s + c.venc, 0);
  return o;
}
function fluxo(rows, campo) {   // campo: recebido | pago
  const ini = periodoIni(), o = {v: 0, w: 0, wa: 0, emdia: 0, jm: 0, meses: new Map()};
  for (const r of rows) {
    const v = r[campo]; if (!r.baixa || !(v > 0) || r.baixa <= ini || r.baixa > DB) continue;
    const d = dayNum(r.baixa) - dayNum(r.emissao), a = dayNum(r.baixa) - dayNum(r.vencimento);
    o.v += v; o.w += d * v; o.wa += a * v; if (a <= 0) o.emdia += v; o.jm += r.juros_multa || 0;
    const m = r.baixa.slice(0, 7), x = o.meses.get(m) || {v: 0, w: 0}; x.v += v; x.w += d * v; o.meses.set(m, x);
  }
  o.prazo = o.v ? o.w / o.v : NaN; o.atraso = o.v ? o.wa / o.v : NaN;
  o.serie = [...o.meses].sort().map(([m, x]) => ({m, v: x.v, dias: x.w / x.v}));
  return o;
}
function prazoConcedido(rows) { const ini = periodoIni(); let w = 0, v = 0; for (const r of rows) if (r.emissao > ini && r.emissao <= DB) { w += (dayNum(r.vencimento) - dayNum(r.emissao)) * r.valor; v += r.valor; } return v ? w / v : NaN; }
function safra(rows) {
  const ini = addMonths(DB.slice(0, 7) + '-01', -F.per + 1).slice(0, 7), m = new Map();
  for (const r of rows) {
    const k = (r.vencimento || '').slice(0, 7); if (!k || k < ini || r.vencimento > DB) continue;
    const o = m.get(k) || {m: k, valor: 0, emdia: 0, atraso: 0, aberto: 0};
    o.valor += r.valor; o.aberto += r.saldo;
    if (r.recebido > 0) { if (r.baixa && r.baixa <= r.vencimento) o.emdia += r.recebido; else o.atraso += r.recebido; }
    m.set(k, o);
  }
  return [...m.values()].sort((a, b) => a.m.localeCompare(b.m));
}
function agrupa(rows, key, campo = 'saldo') {
  const base = DB, m = new Map();
  for (const r of rows) { if (!(r[campo] > 0.009)) continue; const k = typeof key === 'function' ? key(r) : r[key]; const o = m.get(k) || {k, aberto: 0, venc: 0, n: 0}; o.aberto += r[campo]; o.n++; if (r.vencimento < base) o.venc += r[campo]; m.set(k, o); }
  return [...m.values()];
}

// ---------- gráficos SVG ----------
function hbars(items, o = {}) {
  if (!items.length) return '<p class="note">Sem valores para os filtros escolhidos.</p>';
  const W = 560, rh = 24, lw = 170, H = items.length * rh + 6, max = Math.max(1, ...items.map((i) => Math.max(i.a || 0, i.b || 0)));
  const sc = (v) => (W - lw - 130) * v / max;
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(o.aria || '') + '">';
  items.forEach((it, i) => {
    const y = i * rh + 3, lab = String(it.label).length > 26 ? String(it.label).slice(0, 25) + '…' : it.label;
    s += '<g><title>' + esc(it.tip || it.label) + '</title><text x="' + (lw - 8) + '" y="' + (y + 15) + '" text-anchor="end">' + esc(lab) + '</text>';
    if (it.a != null) s += '<rect x="' + lw + '" y="' + (y + 3) + '" width="' + Math.max(1, sc(it.a)) + '" height="' + (rh - 8) + '" rx="2" fill="var(--light)"/>';
    s += '<rect x="' + lw + '" y="' + (y + 3) + '" width="' + Math.max(1, sc(it.b)) + '" height="' + (rh - 8) + '" rx="2" fill="' + (it.color || o.color || 'var(--red)') + '"/>';
    s += '<text x="' + (lw + Math.max(sc(it.a || 0), sc(it.b)) + 6) + '" y="' + (y + 15) + '">' + esc(it.note) + '</text></g>';
  });
  return s + '</svg>';
}
function cols(items, o) {   // items: {label, stacks:[{v,color,name}], line?}
  if (!items.length) return '<p class="note">Sem valores no período.</p>';
  const W = 560, H = 240, pl = 52, pr = o.line ? 40 : 10, pt = 10, pb = 26, iw = W - pl - pr, ih = H - pt - pb;
  const max = Math.max(1, ...items.map((i) => i.stacks.reduce((s, x) => s + x.v, 0))) * 1.08;
  const lmax = o.line ? Math.max(1, ...items.map((i) => i.line || 0)) * 1.15 : 1;
  const bw = iw / items.length, y = (v) => pt + ih - ih * v / max, yl = (v) => pt + ih - ih * v / lmax;
  let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(o.aria || '') + '">';
  for (let g = 0; g <= 4; g++) { const v = max * g / 4; s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#eef1f5"/><text x="' + (pl - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + esc(short(v)) + '</text>';
    if (o.line) s += '<text x="' + (W - pr + 6) + '" y="' + (yl(lmax * g / 4) + 4) + '">' + esc(o.lineFmt(lmax * g / 4)) + '</text>'; }
  const step = Math.ceil(items.length / 12);
  items.forEach((it, i) => {
    let acc = 0; const x = pl + i * bw + bw * 0.15, w = bw * 0.7;
    s += '<g><title>' + esc(it.tip) + '</title>';
    for (const st of it.stacks) { const h = ih * st.v / max; s += '<rect x="' + x + '" y="' + (y(acc) - h) + '" width="' + w + '" height="' + Math.max(0, h) + '" fill="' + st.color + '"/>'; acc += st.v; }
    s += '<rect x="' + (pl + i * bw) + '" y="' + pt + '" width="' + bw + '" height="' + ih + '" fill="transparent"/></g>';
    if (i % step === 0) s += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(it.label) + '</text>';
  });
  if (o.line) {
    const pts = items.map((it, i) => (pl + i * bw + bw / 2) + ',' + yl(it.line || 0));
    s += '<polyline fill="none" stroke="#111827" stroke-width="2" points="' + pts.join(' ') + '"/>' + items.map((it, i) => '<circle cx="' + (pl + i * bw + bw / 2) + '" cy="' + yl(it.line || 0) + '" r="3" fill="#111827"><title>' + esc(it.tip) + '</title></circle>').join('');
  }
  return s + '</svg>';
}
const legend = (arr) => '<div class="legend">' + arr.map(([c, t]) => '<span><i style="background:' + c + '"></i>' + esc(t) + '</span>').join('') + '</div>';

// ---------- componentes ----------
const card = (l, v, f = '', cls = '') => '<div class="card ' + cls + '"><small>' + esc(l) + '</small><strong>' + esc(v) + '</strong><span>' + esc(f) + '</span></div>';
const tag = (t, c) => (t ? '<span class="tag ' + c + '">' + esc(t) + '</span>' : '');
function table(id, headers, rows, numCols = [], o = {}) {
  const st = sort[id];
  if (st) rows = rows.slice().sort((a, b) => { const x = a.sort?.[st.c] ?? a.cells[st.c], y = b.sort?.[st.c] ?? b.cells[st.c]; return (x > y ? 1 : x < y ? -1 : 0) * st.d; });
  const body = rows.length ? rows.map((r) => '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + r.cells.map((c, i) => '<td class="' + (numCols.includes(i) ? 'n' : '') + '">' + (r.html?.[i] ?? esc(c)) + '</td>').join('') + '</tr>').join('') : '<tr><td colspan="' + headers.length + '" class="muted">Sem registros no filtro.</td></tr>';
  const foot = o.total ? '<tr class="tot">' + o.total.map((c, i) => '<td class="' + (numCols.includes(i) ? 'n' : '') + '">' + esc(c) + '</td>').join('') + '</tr>' : '';
  return '<div class="scroll"' + (o.maxh ? ' style="max-height:' + o.maxh + 'px"' : '') + '><table data-id="' + id + '"><thead><tr>' + headers.map((h, i) => '<th data-c="' + i + '" class="' + (numCols.includes(i) ? 'n' : '') + '">' + esc(h) + (st && st.c === i ? (st.d > 0 ? ' ▲' : ' ▼') : '') + '</th>').join('') + '</tr></thead><tbody>' + body + foot + '</tbody></table></div>';
}
function recorte() {
  const p = [];
  p.push(F.emp.size ? 'Empresas: ' + [...F.emp].map(empNome).join(', ') : 'Todas as empresas');
  p.push({sem: 'sem intragrupo', todos: 'com intragrupo', so: 'somente intragrupo'}[F.intra] + (F.contra ? ' (' + F.contra + ')' : ''));
  p.push({sem: 'sem descontados', todos: 'com descontados', so: 'somente descontados'}[F.desc]);
  return p.join(' · ');
}

// ---------- telas ----------
function viewGeral() {
  const rs = recF(), c = carteira(rs), fr = fluxo(rs, 'recebido'), ps = pagF(), cp = carteira(ps.map((r) => ({...r, cliente_cod: r.fornecedor_cod, cliente: r.fornecedor}))), fp = fluxo(ps, 'pago');
  const all = carteira(recF({anyIntra: true})), grpOnly = carteira(recF({anyIntra: true}).filter((r) => r._grp));
  const pAll = carteira(pagF({anyIntra: true})), pGrp = carteira(pagF({anyIntra: true}).filter((r) => r._grp));
  const top1 = c.ranking[0];
  const L = [];
  L.push('Vencido de <b>' + money(c.venc) + '</b> (' + pct(c.venc, c.total) + ' da carteira de ' + money(c.total) + '). Os 20 maiores devedores concentram <b>' + pct(c.top20, c.venc) + '</b>' + (top1 ? '; o maior (' + esc(top1.nome) + ') responde por ' + pct(top1.venc, c.venc) + '.' : '.'));
  if (grpOnly.total > 0) L.push('Intragrupo no receber: <b>' + money(grpOnly.total) + '</b> em aberto, dos quais <b>' + money(grpOnly.venc) + '</b> vencidos (' + pct(grpOnly.venc, all.venc) + ' de todo o vencido). ' + (F.intra === 'sem' ? 'Esses valores estão <b>fora</b> dos números acima.' : F.intra === 'so' ? 'Os números acima são <b>só</b> do grupo.' : 'Esses valores estão <b>dentro</b> dos números acima.'));
  if (pGrp.total > 0) L.push('Intragrupo no pagar: <b>' + money(pGrp.total) + '</b> em aberto, <b>' + pct(pGrp.venc, pAll.venc) + '</b> do contas a pagar vencido. Saldos antigos entre empresas do grupo merecem conciliação e, se for o caso, baixa por encontro de contas.');
  if (Number.isFinite(fr.prazo)) L.push('PMR de <b>' + d1(fr.prazo) + ' dias</b> contra PMP de <b>' + d1(fp.prazo) + ' dias</b>: ' + (fr.prazo > fp.prazo ? 'a empresa financia o cliente por <b>' + d1(fr.prazo - fp.prazo) + ' dias</b> a mais do que recebe de prazo dos fornecedores.' : 'o prazo de fornecedores cobre o prazo concedido a clientes.') + ' Atraso médio no recebimento: ' + d1(fr.atraso) + ' dias (negativo = antecipado).');
  L.push('Vencido há mais de 90 dias: <b>' + money(c.v90) + '</b> (' + pct(c.v90, c.venc) + ' do vencido) — avaliar protesto, jurídico e provisão.');
  const byE = new Map();
  for (const x of agrupa(rs, 'filial')) byE.set(x.k, {e: x.k, ra: x.aberto, rv: x.venc, pa: 0, pv: 0});
  for (const x of agrupa(ps, 'filial')) { const o = byE.get(x.k) || {e: x.k, ra: 0, rv: 0, pa: 0, pv: 0}; o.pa = x.aberto; o.pv = x.venc; byE.set(x.k, o); }
  const eRows = [...byE.values()].sort((a, b) => a.e.localeCompare(b.e));
  let h = '<p class="note"><b>Recorte:</b> ' + esc(recorte()) + ' · data-base ' + fdate(DB) + '</p><div class="cards">' +
    card('Carteira a receber', money(c.total), num(c.n) + ' títulos') +
    card('Vencido a receber', money(c.venc), pct(c.venc, c.total) + ' da carteira', 'alert') +
    card('Vencido +90 dias', money(c.v90), pct(c.v90, c.venc) + ' do vencido', c.v90 ? 'alert' : '') +
    card('PMR', d1(fr.prazo) + ' dias', 'emissão → recebimento, ' + F.per + ' meses') +
    card('Total a pagar', money(cp.total), num(cp.n) + ' títulos') +
    card('Vencido a pagar', money(cp.venc), pct(cp.venc, cp.total) + ' do total', 'alert') +
    card('PMP', d1(fp.prazo) + ' dias', 'emissão → pagamento, ' + F.per + ' meses') +
    card('Intragrupo em aberto', money(grpOnly.total), 'receber · pagar: ' + money(pGrp.total)) + '</div>';
  h += '<div class="concl"><h3>Conclusões do recorte</h3><ol>' + L.map((x) => '<li>' + x + '</li>').join('') + '</ol></div>';
  h += '<div class="grid2"><div class="panel"><h3>Carteira a receber por faixa</h3><p class="sub">Dias em relação ao vencimento</p>' +
    table('aging', ['Faixa', 'Títulos', 'Saldo', '% carteira'], FAIXAS.map((f, i) => ({cells: [f, num(c.aging[i][0]), money(c.aging[i][1]), pct(c.aging[i][1], c.total)], sort: [i, c.aging[i][0], c.aging[i][1], c.aging[i][1]]})), [1, 2, 3], {total: ['Total', num(c.n), money(c.total), '100%']}) + '</div>' +
    '<div class="panel"><h3>Saldo vencido por faixa</h3><p class="sub">Valores em R$</p>' + cols(FAIXAS.slice(4).map((f, i) => ({label: f.replace('Vencido ', ''), stacks: [{v: c.aging[i + 4][1], color: 'var(--red)'}], tip: f + ': ' + money(c.aging[i + 4][1])})), {aria: 'Vencido por faixa'}) + '</div></div>';
  h += '<div class="panel"><h3>Por empresa</h3><p class="sub">Receber e pagar no recorte atual</p>' + table('porEmp', ['Empresa', 'Filial', 'A receber', 'Vencido a receber', '% vencido', 'A pagar', 'Vencido a pagar', 'Posição líquida'], eRows.map((o) => ({cells: [empNome(o.e), o.e, money(o.ra), money(o.rv), pct(o.rv, o.ra), money(o.pa), money(o.pv), money(o.ra - o.pa)], sort: [empNome(o.e), o.e, o.ra, o.rv, o.ra ? o.rv / o.ra : 0, o.pa, o.pv, o.ra - o.pa], html: {4: o.ra && o.rv / o.ra > 0.1 ? tag(pct(o.rv, o.ra), 'red') : pct(o.rv, o.ra)}})), [2, 3, 4, 5, 6, 7]) + '</div>';
  h += '<div class="panel"><h3>10 maiores devedores</h3>' + rankTable(c.ranking.slice(0, 10), 'top10') + '</div>';
  return h;
}
function rankTable(list, id) {
  return table(id, ['#', 'Empresa', 'Cliente', 'Nome', 'UF', 'Vendedor', 'Grupo', 'Vencido', 'Títulos', 'Maior atraso', 'Status cobrança'], list.map((x, i) => {
    const ci = cobInfo(x);
    return {cells: [i + 1, empNome(x.filial), x.cod, x.nome, x.uf, x.vendedor, x.grp, money2(x.venc), x.n, x.max + ' dias', ci.alerta], sort: [i, x.filial, x.cod, x.nome, x.uf, x.vendedor, x.grp, x.venc, x.n, x.max, ci.alerta], html: {6: tag(x.grp, 'blue'), 10: tag(ci.alerta, ci.cls)}};
  }), [0, 7, 8, 9]);
}
function viewReceber() {
  const rs = recF(), c = carteira(rs), fr = fluxo(rs, 'recebido'), sf = safra(rs);
  let h = '<p class="note"><b>Recorte:</b> ' + esc(recorte()) + '</p><div class="cards">' +
    card('Carteira em aberto', money(c.total), num(c.n) + ' títulos') + card('Vencido', money(c.venc), num(c.nv) + ' títulos · ' + num(c.ranking.length) + ' clientes', 'alert') +
    card('% Inadimplência', pct(c.venc, c.total), 'vencido ÷ carteira', 'alert') + card('Vencido +30 dias', money(c.v30), pct(c.v30, c.venc) + ' do vencido') +
    card('PMR', d1(fr.prazo) + ' dias', 'emissão → baixa, ponderado') + card('Prazo concedido', d1(prazoConcedido(rs)) + ' dias', 'emissão → vencimento') +
    card('Atraso médio', d1(fr.atraso) + ' dias', 'vencimento → baixa') + card('Recebido no período', money(fr.v), 'juros e multas: ' + money(fr.jm), 'good') + '</div>';
  h += '<div class="grid2"><div class="panel"><h3>Inadimplência por mês de vencimento</h3><p class="sub">Como foi pago o que venceu em cada mês · linha: % ainda em aberto</p>' +
    legend([['var(--green)', 'Pago em dia'], ['#e3a21a', 'Pago com atraso'], ['var(--red)', 'Em aberto']]) +
    cols(sf.map((o) => ({label: fmes(o.m), stacks: [{v: o.emdia, color: 'var(--green)'}, {v: o.atraso, color: '#e3a21a'}, {v: o.aberto, color: 'var(--red)'}], line: o.valor ? o.aberto / o.valor * 100 : 0,
      tip: fmes(o.m) + ' · venceu ' + money(o.valor) + ' · em dia ' + money(o.emdia) + ' · com atraso ' + money(o.atraso) + ' · em aberto ' + money(o.aberto) + ' (' + pct(o.aberto, o.valor) + ')'})), {line: true, lineFmt: (v) => Math.round(v) + '%', aria: 'Inadimplência por mês'}) + '</div>' +
    '<div class="panel"><h3>Recebimentos e PMR por mês</h3><p class="sub">Barras: valor recebido · linha: PMR (dias)</p>' +
    cols(fr.serie.map((o) => ({label: fmes(o.m), stacks: [{v: o.v, color: 'var(--navy)'}], line: o.dias, tip: fmes(o.m) + ' · recebido ' + money(o.v) + ' · PMR ' + d1(o.dias) + ' dias'})), {line: true, lineFmt: (v) => Math.round(v) + 'd', aria: 'Recebimentos por mês'}) + '</div></div>';
  const bar = (k, n = 15) => hbars(agrupa(rs, k).sort((a, b) => b.venc - a.venc).filter((x) => x.venc > 0).slice(0, n).map((x) => ({label: x.k, a: x.aberto, b: x.venc, note: short(x.venc) + ' · ' + pct(x.venc, x.aberto), tip: x.k + ': aberto ' + money(x.aberto) + ', vencido ' + money(x.venc)})));
  h += '<div class="grid2"><div class="panel"><h3>Vencido por região</h3><p class="sub">Barra clara: carteira · escura: vencido · % inadimplência</p>' + bar('regiao') + '</div>' +
    '<div class="panel"><h3>Vencido por cobrador / portador</h3><p class="sub">Banco ou empresa de cobrança que detém o título</p>' + bar('cobrador') + '</div></div>';
  h += '<div class="grid2"><div class="panel"><h3>Vencido por vendedor</h3><p class="sub">15 maiores</p>' + bar('vendedor') + '</div>' +
    '<div class="panel"><h3>Vencido por usuário de cobrança</h3><p class="sub">Último usuário que acionou o título</p>' + bar('usuario_cobranca') + '</div></div>';
  const ger = agrupa(rs, 'gerente').sort((a, b) => b.venc - a.venc), uf = agrupa(rs, 'uf').sort((a, b) => b.venc - a.venc), cart = agrupa(rs, 'carteira').sort((a, b) => b.aberto - a.aberto);
  const t3 = (id, nome, arr) => table(id, [nome, 'Carteira', 'Vencido', '% vencido'], arr.map((x) => ({cells: [x.k, money(x.aberto), money(x.venc), pct(x.venc, x.aberto)], sort: [x.k, x.aberto, x.venc, x.aberto ? x.venc / x.aberto : 0], html: {3: x.aberto && x.venc / x.aberto > 0.1 ? tag(pct(x.venc, x.aberto), 'red') : pct(x.venc, x.aberto)}})), [1, 2, 3], {maxh: 320});
  h += '<div class="grid2"><div class="panel"><h3>Por gerente</h3>' + t3('ger', 'Gerente', ger) + '</div><div class="panel"><h3>Por UF</h3>' + t3('uf', 'UF', uf) + '</div></div>';
  h += '<div class="panel"><h3>Por carteira (situação do título)</h3>' + t3('cart', 'Carteira', cart) + '</div>';
  return h;
}
function cobInfo(c) {
  const rec = COB[c.filial + '|' + c.cod] || COB[c.k] || {};
  let alerta = '', cls = 'grey';
  if (!rec.status) { alerta = 'Sem tratativa'; cls = 'red'; }
  else if (rec.status === 'Promessa de pagamento') {
    const base = rec.vencido_na_promessa ?? c.venc, val = +rec.valor_prometido || 0;
    if (val > 0 && c.venc <= base - val + 1) { alerta = 'Promessa cumprida'; cls = 'green'; }
    else if (rec.data_promessa && rec.data_promessa < todayIso()) { alerta = 'Promessa vencida'; cls = 'red'; }
    else { alerta = 'Promessa em aberto'; cls = 'amber'; }
  }
  if (!alerta && rec.status && rec.ultimo_contato && dayNum(todayIso()) - dayNum(rec.ultimo_contato) > 7) { alerta = 'Sem contato há +7 dias'; cls = 'amber'; }
  if (!alerta) { alerta = rec.status; cls = 'blue'; }
  return {rec, alerta, cls};
}
function viewCobranca() {
  const c = carteira(recF()), st = $('cStatus')?.value || '', al = $('cAlerta')?.value || '', fx = $('cFaixa')?.value || '';
  let list = c.ranking.map((x) => ({x, ci: cobInfo(x)}));
  if (st) list = list.filter((o) => (o.ci.rec.status || '(sem status)') === st);
  if (al) list = list.filter((o) => o.ci.alerta === al);
  if (fx) list = list.filter((o) => FAIXAS[faixaDe(o.x.max)] === fx);
  const counts = {}; for (const x of c.ranking) { const k = cobInfo(x).alerta; const a = counts[k] || [0, 0]; a[0]++; a[1] += x.venc; counts[k] = a; }
  let h = '<p class="note"><b>Recorte:</b> ' + esc(recorte()) + '</p><div class="cards">' + Object.entries(counts).map(([k, a]) => card(k, num(a[0]) + ' clientes', money(a[1]), k === 'Promessa cumprida' ? 'good' : (k === 'Sem tratativa' || k === 'Promessa vencida') ? 'alert' : '')).join('') + '</div>';
  const opt = (id, vals, sel, all) => '<select id="' + id + '"><option value="">' + all + '</option>' + vals.map((v) => '<option' + (v === sel ? ' selected' : '') + '>' + esc(v) + '</option>').join('') + '</select>';
  h += '<div class="toolbar"><label>Status' + opt('cStatus', ['(sem status)', ...STATUS], st, 'Todos') + '</label><label>Alerta' + opt('cAlerta', ['Sem tratativa', 'Promessa vencida', 'Promessa em aberto', 'Promessa cumprida', 'Sem contato há +7 dias'], al, 'Todos') + '</label><label>Faixa do maior atraso' + opt('cFaixa', FAIXAS.slice(4), fx, 'Todas') + '</label><button class="sec" id="expCob">Exportar CSV</button></div>';
  h += '<p class="note">Uma linha por cliente e empresa com saldo vencido. As colunas amarelas são gravadas ' + (modo === 'supabase' ? '<b>no Supabase</b> e ficam visíveis para toda a equipe' : '<b>só neste navegador</b> (entre com login para gravar no Supabase)') + '. Mostrando ' + num(list.length) + ' de ' + num(c.ranking.length) + '.</p>';
  const sel = (k, f, vals, v) => '<select data-k="' + esc(k) + '" data-f="' + f + '"><option value=""></option>' + vals.map((o) => '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
  const inp = (k, f, type, v) => '<input data-k="' + esc(k) + '" data-f="' + f + '" type="' + type + '" value="' + esc(v ?? '') + '"' + (type === 'number' ? ' step="0.01" min="0"' : '') + '>';
  const rows = list.map(({x, ci}, i) => {
    const k = x.filial + '|' + x.cod, r = ci.rec;
    return {cells: [i + 1, empNome(x.filial), x.cod, x.nome, x.vendedor, money2(x.venc), x.n, x.max, money(x.aVencer), '', '', '', '', '', '', '', ci.alerta],
      sort: [i, x.filial, x.cod, x.nome, x.vendedor, x.venc, x.n, x.max, x.aVencer, r.responsavel || '', r.status || '', r.motivo || '', r.ultimo_contato || '', r.data_promessa || '', +r.valor_prometido || 0, r.obs || '', ci.alerta],
      html: {9: sel(k, 'responsavel', RESP, r.responsavel), 10: sel(k, 'status', STATUS, r.status), 11: sel(k, 'motivo', MOTIVOS, r.motivo), 12: inp(k, 'ultimo_contato', 'date', r.ultimo_contato), 13: inp(k, 'data_promessa', 'date', r.data_promessa), 14: inp(k, 'valor_prometido', 'number', r.valor_prometido), 15: inp(k, 'obs', 'text', r.obs), 16: tag(ci.alerta, ci.cls)}};
  });
  return h + table('cob', ['#', 'Empresa', 'Cliente', 'Nome', 'Vendedor', 'Vencido', 'Títulos', 'Maior atraso', 'A vencer', 'Responsável', 'Status', 'Motivo do atraso', 'Último contato', 'Data promessa', 'Valor prometido', 'Próxima ação / obs.', 'Alerta'], rows, [0, 5, 6, 7, 8]);
}
function viewTitulos() {
  const base = $('tBase')?.value || 'receber', fx = $('tFaixa')?.value || '';
  const src = base === 'receber' ? recF() : pagF();
  let ts = src.filter((t) => t.saldo > 0.009).map((t) => ({t, at: dayNum(DB) - dayNum(t.vencimento)})).filter((o) => !fx || (fx === 'Vencidos' ? o.at > 0 : FAIXAS[faixaDe(o.at)] === fx));
  ts.sort((a, b) => b.t.saldo - a.t.saldo);
  const per = 300, pg = Math.min(page.titulos, Math.max(0, Math.ceil(ts.length / per) - 1)); page.titulos = pg;
  const opt = (id, vals, sel, all) => '<select id="' + id + '">' + (all ? '<option value="">' + all + '</option>' : '') + vals.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  let h = '<div class="toolbar"><label>Base' + opt('tBase', [['receber', 'Contas a receber'], ['pagar', 'Contas a pagar']], base) + '</label><label>Faixa' + opt('tFaixa', [['Vencidos', 'Vencidos'], ...FAIXAS.map((f) => [f, f])], fx, 'Todas') + '</label><button class="sec" id="expTit">Exportar CSV (' + num(ts.length) + ')</button></div>';
  h += '<p class="note">' + num(ts.length) + ' títulos em aberto · ' + money2(ts.reduce((s, o) => s + o.t.saldo, 0)) + ' · ordenado por saldo · ' + esc(recorte()) + '</p>';
  const rec = base === 'receber';
  const headers = rec ? ['Empresa', 'Cliente', 'Nome', 'Grupo', 'Vendedor', 'Título', 'Emissão', 'Vencimento', 'Dias de atraso', 'Faixa', 'Carteira', 'Saldo'] : ['Empresa', 'Fornecedor', 'Nome', 'Grupo', 'Natureza', 'Título', 'Emissão', 'Vencimento', 'Dias de atraso', 'Faixa', 'Tipo', 'Saldo'];
  h += table('tit', headers, ts.slice(pg * per, pg * per + per).map(({t, at}) => ({
    cells: [empNome(t.filial), rec ? t.cliente_cod : t.fornecedor_cod, rec ? t.cliente : t.fornecedor, t._grp, rec ? t.vendedor : t.natureza, t.titulo, fdate(t.emissao), fdate(t.vencimento), Math.max(0, at), FAIXAS[faixaDe(at)], rec ? t.carteira : t.tipo, money2(t.saldo)],
    sort: [t.filial, rec ? t.cliente_cod : t.fornecedor_cod, rec ? t.cliente : t.fornecedor, t._grp, '', t.titulo, t.emissao, t.vencimento, at, faixaDe(at), '', t.saldo], html: {3: tag(t._grp, 'blue')}})), [8, 11]);
  h += '<div class="pager"><button class="sec" id="pgPrev" ' + (pg ? '' : 'disabled') + '>Anterior</button><span>Página ' + (pg + 1) + ' de ' + Math.max(1, Math.ceil(ts.length / per)) + '</span><button class="sec" id="pgNext" ' + ((pg + 1) * per < ts.length ? '' : 'disabled') + '>Próxima</button></div>';
  return h;
}
function viewPagar() {
  const ps = pagF(), fp = fluxo(ps, 'pago'), base = dayNum(DB);
  let ab = 0, venc = 0, nv = 0, v7 = 0, v30 = 0;
  for (const r of ps) { if (!(r.saldo > 0.009)) continue; ab += r.saldo; const d = dayNum(r.vencimento) - base; if (d < 0) { venc += r.saldo; nv++; } else { if (d <= 7) v7 += r.saldo; if (d <= 30) v30 += r.saldo; } }
  let h = '<p class="note"><b>Recorte:</b> ' + esc(recorte()) + '</p><div class="cards">' + card('Total a pagar', money(ab), 'saldo na data-base') + card('Vencido não pago', money(venc), num(nv) + ' títulos', 'alert') +
    card('Vence em 7 dias', money(v7), 'necessidade de caixa imediata') + card('Vence em 30 dias', money(v30), 'inclui os 7 dias') + card('PMP', d1(fp.prazo) + ' dias', 'emissão → pagamento') +
    card('Pago no período', money(fp.v), pct(fp.emdia, fp.v) + ' pago até o vencimento', 'good') + '</div>';
  const sem = [{l: 'Vencido', v: 0}]; for (let i = 0; i < 8; i++) sem.push({l: fdate(isoOf(base + i * 7)).slice(0, 5), v: 0, tip: fdate(isoOf(base + i * 7)) + ' a ' + fdate(isoOf(base + i * 7 + 6))});
  for (const r of ps) { if (!(r.saldo > 0.009)) continue; const d = dayNum(r.vencimento) - base; if (d < 0) sem[0].v += r.saldo; else if (d < 56) sem[1 + Math.floor(d / 7)].v += r.saldo; }
  h += '<div class="grid2"><div class="panel"><h3>Agenda de pagamentos</h3><p class="sub">Vencido e próximas 8 semanas</p>' + cols(sem.map((s, i) => ({label: s.l, stacks: [{v: s.v, color: i ? 'var(--navy)' : 'var(--red)'}], tip: (s.tip || 'Vencido') + ': ' + money(s.v)})), {aria: 'Agenda de pagamentos'}) + '</div>' +
    '<div class="panel"><h3>Pagamentos e PMP por mês</h3><p class="sub">Barras: valor pago · linha: PMP (dias)</p>' + cols(fp.serie.map((o) => ({label: fmes(o.m), stacks: [{v: o.v, color: 'var(--navy)'}], line: o.dias, tip: fmes(o.m) + ' · pago ' + money(o.v) + ' · PMP ' + d1(o.dias) + ' dias'})), {line: true, lineFmt: (v) => Math.round(v) + 'd', aria: 'Pagamentos por mês'}) + '</div></div>';
  const forn = agrupa(ps, 'fornecedor').sort((a, b) => b.aberto - a.aberto).slice(0, 15);
  const ini = periodoIni(), nat = new Map(); for (const r of ps) if (r.baixa > ini && r.baixa <= DB && r.pago > 0) nat.set(r.natureza, (nat.get(r.natureza) || 0) + r.pago);
  h += '<div class="grid2"><div class="panel"><h3>Maiores fornecedores em aberto</h3><p class="sub">Barra clara: em aberto · escura: vencido</p>' + hbars(forn.map((x) => ({label: x.k, a: x.aberto, b: x.venc, note: short(x.aberto) + (x.venc ? ' · venc. ' + short(x.venc) : ''), tip: x.k + ': aberto ' + money(x.aberto) + ', vencido ' + money(x.venc)}))) + '</div>' +
    '<div class="panel"><h3>Pagamentos por natureza</h3><p class="sub">10 maiores no período</p>' + hbars([...nat].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => ({label: k, b: v, color: 'var(--navy)', note: short(v), tip: k + ': ' + money(v)}))) + '</div></div>';
  return h;
}
function viewIntragrupo() {
  const rs = recF({anyIntra: true, anyDesc: true}).filter((r) => r._grp && r.saldo > 0.009), ps = pagF({anyIntra: true}).filter((r) => r._grp && r.saldo > 0.009);
  const byPar = new Map(), key = (a, b) => a + '→' + b;
  const add = (a, b, f, r) => { const k = key(a, b), o = byPar.get(k) || {a, b, rec: 0, recV: 0, pag: 0, pagV: 0}; o[f] += r.saldo; if (r.vencimento < DB) o[f + 'V'] += r.saldo; byPar.set(k, o); };
  rs.forEach((r) => add(r._emp, r._grp, 'rec', r)); ps.forEach((r) => add(r._emp, r._grp, 'pag', r));
  const pares = [...byPar.values()].sort((x, y) => (y.rec + y.pag) - (x.rec + x.pag));
  const naProtheus = new Set(Object.values(FILNOME));
  // conciliação: A a receber de B x B a pagar a A
  const conc = [];
  for (const o of pares) { if (!naProtheus.has(o.b)) continue; const inv = byPar.get(key(o.b, o.a)) || {pag: 0}; if (o.rec) conc.push({a: o.a, b: o.b, rec: o.rec, pag: inv.pag, dif: o.rec - inv.pag}); }
  for (const o of pares) { if (!naProtheus.has(o.b) || !o.pag) continue; const inv = byPar.get(key(o.b, o.a)) || {rec: 0}; if (!inv.rec) conc.push({a: o.b, b: o.a, rec: 0, pag: o.pag, dif: -o.pag}); }
  const tRec = rs.reduce((s, r) => s + r.saldo, 0), tPag = ps.reduce((s, r) => s + r.saldo, 0);
  let h = '<p class="note">Esta aba sempre mostra <b>só</b> as operações com empresas do grupo (lista em <b>Atualizar dados → Empresas do grupo</b>), respeitando o filtro de empresas e a busca. A identificação é pela raiz do CNPJ do cliente (SA1) e do fornecedor (SA2).</p><div class="cards">' +
    card('A receber do grupo', money(tRec), num(rs.length) + ' títulos') + card('A pagar ao grupo', money(tPag), num(ps.length) + ' títulos') +
    card('Vencido a receber do grupo', money(rs.filter((r) => r.vencimento < DB).reduce((s, r) => s + r.saldo, 0)), 'cobrança interna', 'alert') +
    card('Vencido a pagar ao grupo', money(ps.filter((r) => r.vencimento < DB).reduce((s, r) => s + r.saldo, 0)), 'candidato a encontro de contas', 'alert') + '</div>';
  h += '<div class="panel"><h3>Saldos entre empresas</h3><p class="sub">Empresa do Protheus × contraparte do grupo</p>' + table('pares', ['Empresa', 'Contraparte', 'A receber', 'Vencido a receber', 'A pagar', 'Vencido a pagar', 'Líquido'], pares.map((o) => ({cells: [o.a, o.b, money2(o.rec), money2(o.recV), money2(o.pag), money2(o.pagV), money2(o.rec - o.pag)], sort: [o.a, o.b, o.rec, o.recV, o.pag, o.pagV, o.rec - o.pag]})), [2, 3, 4, 5, 6], {total: ['Total', '', money2(tRec), '', money2(tPag), '', money2(tRec - tPag)]}) + '</div>';
  h += '<div class="panel"><h3>Conciliação entre empresas do Protheus</h3><p class="sub">O que A tem a receber de B deveria ser igual ao que B tem a pagar a A. Diferença = ajuste a investigar antes da eliminação na consolidação.</p>' +
    (conc.length ? table('conc', ['Credora (A)', 'Devedora (B)', 'A receber em A', 'A pagar em B', 'Diferença'], conc.map((o) => ({cells: [o.a, o.b, money2(o.rec), money2(o.pag), money2(o.dif)], sort: [o.a, o.b, o.rec, o.pag, o.dif], html: {4: Math.abs(o.dif) > 1 ? tag(money2(o.dif), 'red') : tag('Conciliado', 'green')}})), [2, 3, 4]) : '<p class="note">Sem saldos entre empresas que operam no Protheus.</p>') +
    '<p class="note">Só a APS tem títulos a receber nesta exportação. Quando as outras filiais tiverem contas a receber, a conciliação passa a cruzar os dois lados.</p></div>';
  return h;
}
function viewDados() {
  let h = '<div class="grid2"><div class="panel"><h3>Atualizar dados</h3><ol class="steps">' +
    '<li>Exporte do Protheus (Consulta Genérica): <b>SE1, SE2</b> (obrigatórios) e <b>SA1, SA2, SA3, SA6, FRV, SED</b>.</li>' +
    '<li>Data-base (dia da extração): <input type="date" id="dbDate" value="' + esc(pending?.database || todayIso()) + '"></li>' +
    '<li><button id="pick">Selecionar arquivos</button> <span id="pstatus" class="muted"></span></li>' +
    '<li>Confira o resumo e clique em <b>' + (modo === 'supabase' ? 'Publicar no Supabase' : 'Usar neste navegador') + '</b>.</li></ol>' +
    '<p class="note">Cada carga <b>substitui</b> as bases inteiras: nada é somado nem duplicado. As tratativas da cobrança e a lista de empresas do grupo são mantidas.</p></div>';
  h += '<div class="panel"><h3>Resumo da carga</h3>';
  if (pending) {
    const p = pending, sR = p.receber.reduce((s, r) => s + r.saldo, 0), sP = p.pagar.reduce((s, r) => s + r.saldo, 0);
    const gR = p.receber.filter((r) => r.cnpj && GRAIZ.has(r.cnpj.slice(0, 8))).length, gP = p.pagar.filter((r) => r.cnpj && GRAIZ.has(r.cnpj.slice(0, 8))).length;
    h += '<table><tbody>' + Object.entries(p.files).map(([k, n]) => '<tr><td><b>' + k + '</b></td><td class="n">' + num(n) + ' linhas</td></tr>').join('') + '</tbody></table>' +
      '<p>Data-base <b>' + fdate(p.database) + '</b> · receber: <b>' + num(p.receber.length) + '</b> títulos, saldo <b>' + money2(sR) + '</b> · pagar: <b>' + num(p.pagar.length) + '</b> títulos, saldo <b>' + money2(sP) + '</b></p>' +
      '<p class="note">Intragrupo reconhecido: ' + num(gR) + ' títulos a receber e ' + num(gP) + ' a pagar.</p>' +
      (p.ignorados.length ? '<p class="muted">Ignorados: ' + esc(p.ignorados.join(', ')) + '</p>' : '') + (p.avisos.length ? '<ul>' + p.avisos.map((w) => '<li class="muted">' + esc(w) + '</li>').join('') + '</ul>' : '') +
      '<div class="progress" id="upProg" hidden><div></div></div><p class="note" id="upStatus"></p>' +
      (modo === 'supabase' ? '<button id="sendSb">Publicar no Supabase</button> ' : '') + '<button class="sec" id="useLocal">Só visualizar (não publica)</button> <button class="sec" id="cancel">Cancelar</button>';
  } else h += '<p class="muted">Nenhuma carga em andamento.</p>';
  h += '</div></div>';
  h += '<div class="grid2"><div class="panel"><h3>Histórico de cargas</h3>' + (CARGAS.length ? table('cargas', ['Data-base', 'Enviado em', 'Usuário', 'Receber', 'Pagar', 'Saldo receber', 'Saldo pagar'], CARGAS.map((c) => ({cells: [fdate(c.data_base), new Date(c.criado_em).toLocaleString('pt-BR'), c.usuario, num(c.linhas_receber), num(c.linhas_pagar), money(c.saldo_receber), money(c.saldo_pagar)], sort: [c.data_base, c.criado_em]})), [3, 4, 5, 6], {maxh: 300}) : '<p class="muted">' + (modo === 'supabase' ? 'Nenhuma carga registrada.' : 'Disponível com login no Supabase.') + '</p>') + '</div>';
  const cliG = new Map(); for (const r of R) if (r._grp) cliG.set(r.cliente_cod, r); const forG = new Map(); for (const r of P) if (r._grp) forG.set(r.fornecedor_cod, r);
  h += '<div class="panel"><h3>Empresas do grupo</h3><p class="note">Fonte: tabela <b>empresas_grupo</b> no Supabase (Table Editor). Para incluir ou tirar uma empresa, edite lá e recarregue o painel. A identificação usa a raiz do CNPJ, o que pega matriz e filiais.</p>' +
    table('emp', ['Empresa', 'Razão social', 'CNPJ', 'Tipo', 'Status', 'Filial Protheus'], EMP.map((e) => ({cells: [e.apelido, e.razao_social, String(e.cnpj).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'), e.tipo, e.status, e.filial_protheus || '']})), [], {maxh: 320}) +
    '<p class="note">Reconhecidos nos cadastros: <b>' + num(cliG.size) + '</b> cliente(s) e <b>' + num(forG.size) + '</b> fornecedor(es) do grupo.</p></div></div>';
  return h;
}

// ---------- render ----------
function render() {
  if (!DB && tab !== 'dados') { $('view').innerHTML = '<div class="empty"><p><b>Nenhuma base carregada.</b></p><p>Vá em <b>Atualizar dados</b> e selecione os CSV do Protheus.</p><button id="goUp">Atualizar dados</button></div>'; $('goUp').onclick = () => setTab('dados'); return; }
  const views = {geral: viewGeral, receber: viewReceber, cobranca: viewCobranca, titulos: viewTitulos, pagar: viewPagar, intragrupo: viewIntragrupo, dados: viewDados};
  $('view').innerHTML = views[tab]();
  bindView();
}
function setTab(t) { tab = t; document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t)); history.replaceState(null, '', '#' + t); render(); }
function header() {
  $('hdrinfo').textContent = DB ? 'Data-base ' + fdate(DB) + ' · ' + num(R.length) + ' títulos a receber · ' + num(P.length) + ' a pagar · fonte: ' + (modo === 'supabase' ? 'Supabase' : 'CSV neste navegador') : 'Nenhum dado carregado';
  $('userbox').innerHTML = user ? esc(user.email) + ' <button class="sec" id="logout">Sair</button>' : '';
  if ($('logout')) $('logout').onclick = async () => { await sb.auth.signOut(); location.reload(); };
}
function bindView() {
  document.querySelectorAll('th[data-c]').forEach((th) => th.onclick = () => { const id = th.closest('table').dataset.id, c = +th.dataset.c, s = sort[id]; sort[id] = {c, d: s && s.c === c ? -s.d : -1}; render(); });
  ['cStatus', 'cAlerta', 'cFaixa', 'tFaixa', 'tBase'].forEach((id) => { if ($(id)) $(id).onchange = () => { page.titulos = 0; render(); }; });
  document.querySelectorAll('[data-k]').forEach((el) => el.onchange = () => salvarCobranca(el));
  const on = (id, fn) => { if ($(id)) $(id).onclick = fn; };
  on('pgPrev', () => { page.titulos--; render(); }); on('pgNext', () => { page.titulos++; render(); });
  on('pick', () => $('fileInput').click()); on('cancel', () => { pending = null; render(); });
  on('useLocal', () => usarLocal()); on('sendSb', () => enviarSupabase());
  on('expCob', () => { const c = carteira(recF()); csv('cobranca_' + DB + '.csv', ['Empresa', 'Cliente', 'Nome', 'Vendedor', 'Vencido', 'Títulos', 'Maior atraso', 'Responsável', 'Status', 'Motivo', 'Último contato', 'Data promessa', 'Valor prometido', 'Obs', 'Alerta'], c.ranking.map((x) => { const ci = cobInfo(x), r = ci.rec; return [empNome(x.filial), x.cod, x.nome, x.vendedor, x.venc.toFixed(2).replace('.', ','), x.n, x.max, r.responsavel || '', r.status || '', r.motivo || '', r.ultimo_contato || '', r.data_promessa || '', r.valor_prometido ?? '', r.obs || '', ci.alerta]; })); });
  on('expTit', () => { const rec = ($('tBase')?.value || 'receber') === 'receber', src = (rec ? recF() : pagF()).filter((t) => t.saldo > 0.009);
    csv('titulos_' + (rec ? 'receber' : 'pagar') + '_' + DB + '.csv', ['Empresa', 'Código', 'Nome', 'CNPJ', 'Grupo', rec ? 'Vendedor' : 'Natureza', 'Título', 'Emissão', 'Vencimento', 'Dias atraso', 'Saldo'],
      src.map((t) => [empNome(t.filial), rec ? t.cliente_cod : t.fornecedor_cod, rec ? t.cliente : t.fornecedor, t.cnpj, t._grp, rec ? t.vendedor : t.natureza, t.titulo, fdate(t.emissao), fdate(t.vencimento), Math.max(0, dayNum(DB) - dayNum(t.vencimento)), t.saldo.toFixed(2).replace('.', ',')])); });
}
function csv(name, head, rows) {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const blob = new Blob(['﻿' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- cobrança ----------
async function salvarCobranca(el) {
  const k = el.dataset.k, f = el.dataset.f, r = {...(COB[k] || {})};
  r[f] = el.type === 'number' ? (el.value === '' ? null : +el.value) : (el.value || null);
  if ((f === 'status' && el.value === 'Promessa de pagamento') || f === 'valor_prometido' || f === 'data_promessa') {
    const [fl, cl] = k.split('|'); r.vencido_na_promessa = carteira(R.filter((t) => t.filial === fl && t.cliente_cod === cl)).venc;
  }
  r.atualizado_em = new Date().toISOString(); r.atualizado_por = user ? user.email : 'local';
  COB[k] = r;
  if (modo === 'supabase') {
    const {error} = await sb.from('cobranca').upsert({chave: k, responsavel: r.responsavel || null, status: r.status || null, motivo: r.motivo || null, ultimo_contato: r.ultimo_contato || null, data_promessa: r.data_promessa || null,
      valor_prometido: r.valor_prometido ?? null, vencido_na_promessa: r.vencido_na_promessa ?? null, obs: r.obs || null, atualizado_por: r.atualizado_por, atualizado_em: r.atualizado_em});
    if (error) alert('Não foi possível gravar no Supabase: ' + error.message);
  } else localStorage.setItem('fr-cobranca', JSON.stringify(COB));
  render();
}

// ---------- carga ----------
async function importar(files) {
  const status = (t) => { if ($('pstatus')) $('pstatus').textContent = t; };
  const database = $('dbDate')?.value; if (!database) { alert('Informe a data-base.'); return; }
  try {
    const {T, ignorados} = await Protheus.lerArquivos(files, status);
    const miss = ['SE1', 'SE2'].filter((k) => !T[k]); if (miss.length) throw Error('Faltam as tabelas: ' + miss.join(', ') + '.');
    status('Montando as bases…'); await new Promise((r) => setTimeout(r, 15));
    const b = Protheus.montar(T);
    pending = {database, ...b, ignorados, files: Object.fromEntries(Object.entries(T).map(([k, t]) => [k, t.rows.length]))};
    status(''); render();
  } catch (e) { status(''); alert(e.message); }
}
function aplicar(receber, pagar, database) { R = receber; P = pagar; DB = database || maxData(); prepararGrupo(); montarFiltros(); header(); }
function maxData() { let m = ''; for (const r of R) if (r.emissao > m) m = r.emissao; return m; }
function usarLocal() { const p = pending; pending = null; modo = modo === 'supabase' ? modo : 'local'; aplicar(p.receber, p.pagar, p.database); setTab('geral'); }
async function enviarSupabase() {
  const p = pending, prog = $('upProg'), bar = prog.firstChild, st = $('upStatus'); prog.hidden = false;
  document.querySelectorAll('#sendSb,#useLocal,#cancel').forEach((b) => b.disabled = true);
  try {
    st.textContent = 'Limpando as bases anteriores…';
    const {error: e0} = await sb.rpc('limpar_bases'); if (e0) throw e0;
    const total = p.receber.length + p.pagar.length; let feitos = 0;
    const limpa = (r) => { const o = {...r}; for (const k of ['emissao', 'vencimento', 'baixa']) o[k] = o[k] || null; for (const k of Object.keys(o)) if (k.startsWith('_')) delete o[k]; return o; };
    for (const [tabela, rows] of [['receber', p.receber], ['pagar', p.pagar]]) {
      for (let i = 0; i < rows.length; i += 4000) {
        const lotes = []; for (let j = i; j < Math.min(i + 4000, rows.length); j += 1000) lotes.push(rows.slice(j, j + 1000).map(limpa));
        const res = await Promise.all(lotes.map((l) => sb.from(tabela).insert(l)));
        for (const r of res) if (r.error) throw r.error;
        feitos += lotes.reduce((s, l) => s + l.length, 0); bar.style.width = (feitos / total * 100) + '%';
        st.textContent = 'Enviando ' + tabela + '… ' + num(feitos) + ' de ' + num(total);
      }
    }
    await sb.from('cargas').insert({data_base: p.database, usuario: user.email, linhas_receber: p.receber.length, linhas_pagar: p.pagar.length,
      saldo_receber: Math.round(p.receber.reduce((s, r) => s + r.saldo, 0) * 100) / 100, saldo_pagar: Math.round(p.pagar.reduce((s, r) => s + r.saldo, 0) * 100) / 100});
    st.textContent = 'Carga concluída. Recarregando…';
    pending = null; await carregarSupabase(); setTab('geral');
  } catch (e) {
    st.innerHTML = '<span class="bad">Erro: ' + esc(e.message || e) + '</span> — as bases podem ter ficado incompletas; repita o envio.';
    document.querySelectorAll('#sendSb,#useLocal,#cancel').forEach((b) => b.disabled = false);
  }
}

// ---------- Supabase ----------
async function lerTabela(tabela, cols, msg) {
  const {count, error: e1} = await sb.from(tabela).select('*', {count: 'exact', head: true}); if (e1) throw e1;
  const passo = 1000, pags = Math.ceil((count || 0) / passo), out = [];
  for (let i = 0; i < pags; i += 6) {
    const lote = await Promise.all(Array.from({length: Math.min(6, pags - i)}, (_, k) => sb.from(tabela).select(cols).order('id').range((i + k) * passo, (i + k + 1) * passo - 1)));
    for (const {data, error} of lote) { if (error) throw error; out.push(...data); }
    msg && msg(tabela + ': ' + num(out.length) + ' de ' + num(count));
  }
  return out;
}
const numerico = (rows, campos) => { for (const r of rows) { for (const k of campos) r[k] = Number(r[k]) || 0; for (const k of ['emissao', 'vencimento', 'baixa']) r[k] = r[k] || ''; for (const k of ['cnpj', 'situacao']) r[k] = r[k] || ''; } return rows; };
async function carregarSupabase() {
  const msg = (t) => { $('hdrinfo').textContent = 'Carregando ' + t + '…'; };
  const [emp, cob, cargas] = await Promise.all([sb.from('empresas_grupo').select('*'), sb.from('cobranca').select('*'), sb.from('cargas').select('*').order('criado_em', {ascending: false}).limit(50)]);
  for (const x of [emp, cob, cargas]) if (x.error) throw x.error;
  EMP = emp.data; CARGAS = cargas.data; COB = Object.fromEntries(cob.data.map((c) => [c.chave, c]));
  const receber = numerico(await lerTabela('receber', 'filial,titulo,cliente_cod,cliente,cnpj,uf,regiao,vendedor,gerente,cobrador,usuario_cobranca,situacao,carteira,tipo,emissao,vencimento,baixa,valor,saldo,recebido,juros_multa', msg), ['valor', 'saldo', 'recebido', 'juros_multa']);
  const pagar = numerico(await lerTabela('pagar', 'filial,titulo,fornecedor_cod,fornecedor,cnpj,natureza,tipo,emissao,vencimento,baixa,valor,saldo,pago', msg), ['valor', 'saldo', 'pago']);
  modo = 'supabase';
  aplicar(receber, pagar, CARGAS[0]?.data_base || '');
  if (!DB) DB = maxData();
  header();
}

// ---------- início ----------
function iniciarApp() { $('login').hidden = true; $('app').hidden = false; header(); const t = (location.hash || '').slice(1); setTab(['geral', 'receber', 'cobranca', 'titulos', 'pagar', 'intragrupo', 'dados'].includes(t) ? t : 'geral'); }
function ligarFiltros() {
  const set = (id, key, conv = (v) => v) => { $(id).onchange = () => { F[key] = conv($(id).value); page.titulos = 0; render(); }; };
  set('fIntra', 'intra'); set('fContra', 'contra'); set('fDesc', 'desc'); set('fPer', 'per', Number); set('fVend', 'vendedor'); set('fGer', 'gerente'); set('fCob', 'cobrador'); set('fReg', 'regiao'); set('fUf', 'uf');
  let bt; $('fBusca').oninput = () => { clearTimeout(bt); bt = setTimeout(() => { F.busca = $('fBusca').value.trim().toLowerCase(); page.titulos = 0; render(); }, 250); };
  $('fLimpar').onclick = () => { Object.assign(F, {intra: 'sem', contra: '', desc: 'sem', per: 12, vendedor: '', gerente: '', cobrador: '', regiao: '', uf: '', busca: ''}); F.emp.clear(); $('fBusca').value = ''; montarFiltros(); render(); };
  document.addEventListener('click', (e) => { const box = $('fEmpBox'); if (box.open && !box.contains(e.target)) box.open = false; });
  document.querySelectorAll('#nav button').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
  $('fileInput').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importar(f); };
}

(async function () {
  ligarFiltros();
  const cfg = window.FR_CONFIG || {};
  const temSb = cfg.supabaseUrl && cfg.supabaseAnonKey && !/COLE_AQUI/.test(cfg.supabaseAnonKey) && window.supabase;
  if (!temSb) {   // modo local: CSV no navegador, empresas do grupo padrão
    EMP = (window.FR_EMPRESAS_PADRAO || []); try { COB = JSON.parse(localStorage.getItem('fr-cobranca') || '{}'); } catch (e) { COB = {}; }
    prepararGrupo(); iniciarApp(); return;
  }
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const entrar = async () => {
    const {data: {user: u}} = await sb.auth.getUser(); user = u; modo = 'supabase';
    $('login').hidden = true; $('app').hidden = false; $('view').innerHTML = '<div class="empty">Carregando dados do Supabase…</div>';
    try { await carregarSupabase(); iniciarApp(); }
    catch (e) { $('view').innerHTML = '<div class="empty"><p class="bad">Erro ao ler o Supabase: ' + esc(e.message || e) + '</p><p>Confira se o script <b>supabase/schema.sql</b> foi executado.</p></div>'; header(); }
  };
  if (cfg.loginEmail) { $('login-email-box').hidden = true; $('login-email').value = cfg.loginEmail; }
  $('login-form').onsubmit = async (ev) => {
    ev.preventDefault(); $('login-status').textContent = 'Entrando…';
    const {error} = await sb.auth.signInWithPassword({email: $('login-email').value.trim(), password: $('login-senha').value});
    if (error) { $('login-status').textContent = /invalid/i.test(error.message) ? 'Senha incorreta.' : 'Erro: ' + error.message; return; }
    entrar();
  };
  const {data: {session}} = await sb.auth.getSession();
  if (session) entrar(); else { $('login').hidden = false; $('login-senha').focus(); }
})();
})();

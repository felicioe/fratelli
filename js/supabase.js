// Login e leitura das tabelas "receber" e "pagar" no Supabase.
(function () {
  const cfg = window.FR_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const ok = cfg.supabaseUrl && cfg.supabaseAnonKey && !/COLE_AQUI/.test(cfg.supabaseAnonKey) && window.supabase;
  if (!ok) { $('login').hidden = true; $('carga').hidden = false; return; }   // sem chave: modo CSV
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  const COLS = {
    receber: 'titulo,cliente,uf,regiao,vendedor,gerente,cobrador,usuario_cobranca,carteira,tipo,emissao,vencimento,baixa,valor,saldo,recebido,juros_multa',
    pagar: 'filial,fornecedor,natureza,tipo,emissao,vencimento,baixa,valor,saldo,pago'
  };
  async function ler(tabela) {
    const { count, error: e1 } = await sb.from(tabela).select('id', { count: 'exact', head: true });
    if (e1) throw e1;
    const passo = 1000, paginas = Math.ceil((count || 0) / passo), out = [];
    for (let i = 0; i < paginas; i += 6) {   // 6 páginas em paralelo
      const lote = await Promise.all(Array.from({ length: Math.min(6, paginas - i) }, (_, k) =>
        sb.from(tabela).select(COLS[tabela]).order('id').range((i + k) * passo, (i + k + 1) * passo - 1)));
      for (const { data, error } of lote) { if (error) throw error; out.push(...data); }
      $('login-status').textContent = `Carregando ${tabela}… ${out.length.toLocaleString('pt-BR')} de ${count.toLocaleString('pt-BR')}`;
    }
    return out.map((r) => {
      const o = { ...r };
      for (const k of ['emissao', 'vencimento', 'baixa']) o[k] = r[k] || '';
      for (const k of Object.keys(o)) if (typeof o[k] === 'string' && /^-?\d+(\.\d+)?$/.test(o[k]) && !['titulo', 'uf'].includes(k)) o[k] = Number(o[k]);
      return o;
    });
  }
  async function carregar() {
    $('login-form').hidden = true; $('login-sair').hidden = false;
    try {
      const [receber, pagar] = [await ler('receber'), await ler('pagar')];
      dash.setSource('receber', { status: 'ok', data: receber });
      dash.setSource('pagar', { status: 'ok', data: pagar });
      const { data: { user } } = await sb.auth.getUser();
      $('login-status').textContent = `${receber.length.toLocaleString('pt-BR')} títulos a receber e ${pagar.length.toLocaleString('pt-BR')} a pagar · ${user ? user.email : ''}`;
    } catch (e) {
      $('login-status').textContent = 'Erro ao ler o Supabase: ' + (e.message || e);
      dash.setSource('receber', { status: 'error', data: [] }); dash.setSource('pagar', { status: 'error', data: [] });
    }
  }
  $('login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('login-status').textContent = 'Entrando…';
    const { error } = await sb.auth.signInWithPassword({ email: $('login-email').value.trim(), password: $('login-senha').value });
    if (error) { $('login-status').textContent = 'Login inválido: ' + error.message; return; }
    carregar();
  });
  $('login-sair').addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); });
  $('mostrar-csv').addEventListener('click', () => { $('carga').hidden = !$('carga').hidden; });
  sb.auth.getSession().then(({ data: { session } }) => { if (session) carregar(); });
})();

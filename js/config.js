// Configuração do Supabase.
// A chave publishable (anon) pode ficar aqui: sem login ela não lê nada (RLS ativo nas tabelas).
// NUNCA coloque aqui a chave secret / service_role.
window.FR_CONFIG = {
  supabaseUrl: 'https://nrdbsxycbzudqvrsmffa.supabase.co',
  // Login só com senha: o painel entra sempre com este usuário do Supabase
  loginEmail: 'gerencia.financeiro@fratelli.email',
  supabaseAnonKey: 'sb_publishable_xCCkArEZijRgDbwIvyXQpw_RyOlFUYE'
};

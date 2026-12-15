-- Painel Financeiro Fratelli — tabelas no Supabase
-- Rodar em: Supabase > SQL Editor > New query > colar > Run

create table if not exists public.receber (
  id bigint generated always as identity primary key,
  titulo text, cliente text, uf text, regiao text, vendedor text, gerente text,
  cobrador text, usuario_cobranca text, carteira text, tipo text,
  emissao date, vencimento date, baixa date,
  valor numeric(15,2), saldo numeric(15,2), recebido numeric(15,2), juros_multa numeric(15,2),
  carregado_em timestamptz default now()
);

create table if not exists public.pagar (
  id bigint generated always as identity primary key,
  filial text, fornecedor text, natureza text, tipo text,
  emissao date, vencimento date, baixa date,
  valor numeric(15,2), saldo numeric(15,2), pago numeric(15,2),
  carregado_em timestamptz default now()
);

create index if not exists receber_venc_idx on public.receber (vencimento);
create index if not exists pagar_venc_idx on public.pagar (vencimento);

-- Segurança: ninguém lê sem login (a chave "anon" sozinha não enxerga nada)
alter table public.receber enable row level security;
alter table public.pagar   enable row level security;

drop policy if exists "leitura autenticada" on public.receber;
create policy "leitura autenticada" on public.receber for select to authenticated using (true);
drop policy if exists "leitura autenticada" on public.pagar;
create policy "leitura autenticada" on public.pagar for select to authenticated using (true);

-- Para recarregar a base inteira antes de importar um novo CSV:
-- truncate public.receber; truncate public.pagar;

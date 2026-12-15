-- ============================================================
-- Painel Financeiro Fratelli — Supabase v2
-- Rodar UMA vez em: SQL Editor > New query > colar tudo > Run
-- Recria receber/pagar (os dados voltam pela aba "Atualizar dados" do painel)
-- ============================================================

drop table if exists public.receber cascade;
drop table if exists public.pagar cascade;

create table public.receber (
  id bigint generated always as identity primary key,
  filial text, titulo text, cliente_cod text, cliente text, cnpj text,
  uf text, regiao text, vendedor text, gerente text, cobrador text, usuario_cobranca text,
  situacao text, carteira text, tipo text,
  emissao date, vencimento date, baixa date,
  valor numeric(15,2), saldo numeric(15,2), recebido numeric(15,2), juros_multa numeric(15,2)
);

create table public.pagar (
  id bigint generated always as identity primary key,
  filial text, titulo text, fornecedor_cod text, fornecedor text, cnpj text,
  natureza text, tipo text,
  emissao date, vencimento date, baixa date,
  valor numeric(15,2), saldo numeric(15,2), pago numeric(15,2)
);

-- Empresas do grupo (edite aqui no Table Editor quando entrar/sair empresa)
create table if not exists public.empresas_grupo (
  cnpj text primary key,
  raiz text not null,
  razao_social text,
  apelido text,
  segmento text,
  tipo text,
  municipio_uf text,
  status text,
  filial_protheus text          -- código da filial no Protheus, quando a empresa opera no sistema
);
insert into public.empresas_grupo (cnpj, raiz, razao_social, apelido, segmento, tipo, municipio_uf, status, filial_protheus) values
('44540981000135','44540981','APS IMPORTACAO EXPORTACAO DISTRIBUICAO LTDA','APS','Importação e distribuição','Matriz','Barra Velha/SC','Ativa','060101'),
('45459376000105','45459376','NS IMPORTACAO EXPORTACAO DISTRIBUICAO LTDA','NS','Importação e distribuição','Matriz','Barra Velha/SC','Encerrar','070101'),
('28303604000126','28303604','TID IMPORTACAO E DISTRIBUICAO LTDA','TID','Importação e distribuição','Matriz','Barra Velha/SC','Ativa','050101'),
('33911768000176','33911768','SHELBY IMPORTER AND DISTRIBUTOR COMPANY LTDA.','SHELBY','Importação e distribuição','Matriz','Barra Velha/SC','Ativa','080101'),
('72770225000138','72770225','EUROQUADROS INDUSTRIA IMPORTACAO E EXPORTACAO LTDA','EUROQUADROS','Importação e distribuição','Matriz','Roseira/SP','Ativa',null),
('72770225000561','72770225','EUROQUADROS INDUSTRIA IMPORTACAO E EXPORTACAO LTDA','EUROQUADROS','Importação e distribuição','Filial','Barra Velha/SC','Ativa',null),
('03918685000148','03918685','BEST SELLER BRASIL LTDA','BEST SELLER','E-commerce','Matriz','Barra Velha/SC','Ativa',null),
('65041478000105','65041478','TGD ECOMMERCE EMPRESARIAL LTDA','TGD','E-commerce','Matriz','Barra Velha/SC','Ativa',null),
('61645401000193','61645401','LAD LOG SERVICOS LOGISTICOS LTDA','LAD LOG','Logística','Matriz','Navegantes/SC','Ativa',null),
('57524331000148','57524331','VITT ADMINISTRADORA DE BENS LTDA','VITT','Imobiliário','Matriz','Navegantes/SC','Ativa',null),
('54786182000105','54786182','XTRACK ACADEMIA SJC LTDA','XTRACK SJC','Fitness e locação','Matriz','São José dos Campos/SP','Ativa',null),
('54786182000288','54786182','XTRACK ACADEMIA SJC LTDA','XTRACK SJC','Fitness e locação','Filial','São José dos Campos/SP','Ativa',null),
('65324607000172','65324607','XTRACK ACADEMIA PINDA LTDA','XTRACK PINDA','Fitness e locação','Matriz','Pindamonhangaba/SP','Ativa',null),
('51485583000129','51485583','XTRACK ACADEMIA FRANCHISE LTDA','XTRACK FRANCHISE','Fitness e locação','Matriz','Navegantes/SC','Ativa',null),
('54613701000125','54613701','GD RENTAL LTDA','GD RENTAL','Fitness e locação','Matriz','Navegantes/SC','Ativa','090101'),
('47469294000169','47469294','RENOV TREINAMENTO E DESENVOLVIMENTO PROFISSIONAL LTDA','RENOV','Pessoal','Matriz','Navegantes/SC','Ativa',null),
('31701500000184','31701500','OPUS LOG SERVICOS LTDA','OPUS LOG','Pessoal','Matriz','Navegantes/SC','Ativa',null),
('31701500000265','31701500','OPUS LOG SERVICOS LTDA','OPUS LOG','Pessoal','Filial','Barra Velha/SC','Encerrar',null)
on conflict (cnpj) do update set raiz=excluded.raiz, razao_social=excluded.razao_social, apelido=excluded.apelido,
  segmento=excluded.segmento, tipo=excluded.tipo, municipio_uf=excluded.municipio_uf, status=excluded.status, filial_protheus=excluded.filial_protheus;

-- Tratativas da cobrança (uma linha por filial + cliente)
create table if not exists public.cobranca (
  chave text primary key,
  responsavel text, status text, motivo text, ultimo_contato date, data_promessa date,
  valor_prometido numeric(15,2), vencido_na_promessa numeric(15,2), obs text,
  atualizado_por text, atualizado_em timestamptz default now()
);

-- Histórico de cargas
create table if not exists public.cargas (
  id bigint generated always as identity primary key,
  data_base date, usuario text, linhas_receber int, linhas_pagar int,
  saldo_receber numeric(15,2), saldo_pagar numeric(15,2), criado_em timestamptz default now()
);

create index if not exists receber_venc_idx on public.receber (vencimento);
create index if not exists pagar_venc_idx on public.pagar (vencimento);

-- Limpa as bases antes de uma nova carga (chamado pelo painel)
create or replace function public.limpar_bases() returns void
language sql security definer set search_path = public as
$$ truncate table public.receber, public.pagar restart identity; $$;
revoke all on function public.limpar_bases() from public, anon;
grant execute on function public.limpar_bases() to authenticated;

-- Segurança: só usuários logados leem e gravam
alter table public.receber enable row level security;
alter table public.pagar enable row level security;
alter table public.empresas_grupo enable row level security;
alter table public.cobranca enable row level security;
alter table public.cargas enable row level security;

do $$
declare t text;
begin
  foreach t in array array['receber','pagar','empresas_grupo','cobranca','cargas'] loop
    execute format('drop policy if exists "logado le" on public.%I', t);
    execute format('drop policy if exists "logado grava" on public.%I', t);
    execute format('create policy "logado le" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "logado grava" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- Permissões de tabela para usuários logados (projetos novos do Supabase não concedem automaticamente)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.receber, public.pagar, public.empresas_grupo, public.cobranca, public.cargas to authenticated;
grant usage, select on all sequences in schema public to authenticated;

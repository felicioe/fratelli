-- Correção: "permission denied for table ..." — rodar uma vez no SQL Editor
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.receber, public.pagar, public.empresas_grupo, public.cobranca, public.cargas to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.limpar_bases() to authenticated;

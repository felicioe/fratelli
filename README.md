# Painel Financeiro Fratelli — Contas a Receber e a Pagar

Painel de inadimplência, aging, PMR, PMP, cobrança e intragrupo a partir das exportações do **TOTVS Protheus**, com dados no **Supabase** e login.

## Estrutura
| Arquivo | Função |
|---|---|
| `index.html`, `css/painel.css` | Layout |
| `js/config.js` | URL e chave publishable do Supabase |
| `js/protheus.js` | Lê os CSV do Protheus e monta as bases. **Configurações no topo** (tipos de título, regiões) |
| `js/app.js` | Filtros, indicadores, telas e gravação no Supabase |
| `js/empresas.js` | Empresas do grupo usadas sem Supabase |
| `supabase/schema.sql` | Tabelas, função de carga e segurança (rodar uma vez) |

## Abas
- **Visão geral:** cards, conclusões automáticas, aging, posição por empresa, maiores devedores
- **Receber:** inadimplência por mês de vencimento, PMR, região, cobrador, vendedor, usuário de cobrança, gerente, UF, carteira
- **Cobrança:** tratativas por cliente (responsável, status, motivo, promessa), gravadas no Supabase para toda a equipe
- **Títulos:** lista de receber ou pagar, com exportação CSV
- **Pagar:** agenda 8 semanas, PMP, fornecedores, naturezas
- **Intragrupo:** saldos entre empresas do grupo e conciliação (A a receber de B × B a pagar a A)
- **Atualizar dados:** seleciona os CSV e envia ao Supabase (substitui as bases)

## Filtros
Empresas (uma, várias ou todas) · Operações intragrupo (excluir / incluir / somente) · Contraparte do grupo · Descontados (situação 2 e 7) · Período · Vendedor · Gerente · Cobrador · Região · UF · Busca.

Intragrupo = cliente (SA1) ou fornecedor (SA2) cuja **raiz do CNPJ** está na tabela `empresas_grupo`.

## Atualizar os dados
1. Exporte do Protheus: SE1, SE2, SA1, SA2, SA3, SA6, FRV, SED.
2. Painel → **Atualizar dados** → data-base → **Selecionar arquivos** → **Enviar ao Supabase**.

## Regras de cálculo
- **Receber:** tipos NF, FT, CH, DP, RC, CC (sem NCC e RA). **Pagar:** NF, RC, TX, ISS, INS, DP, FT (sem PA, NDF e PR), emitidos desde 2025 ou em aberto.
- **Vencido:** saldo com vencimento real anterior à data-base.
- **PMR / PMP:** dias entre emissão e baixa, ponderados pelo valor baixado no período.

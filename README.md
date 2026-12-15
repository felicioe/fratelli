# Painel Financeiro Fratelli — Contas a Receber e a Pagar

Dashboard de inadimplência, aging, PMR, PMP e agenda de pagamentos a partir das exportações do **TOTVS Protheus** (Consulta Genérica).

## Como usar (sem servidor)
1. Abra o `index.html` (ou o link do GitHub Pages).
2. Em **Carregar exportações do Protheus**, selecione de uma vez os CSV:
   - **Obrigatórios:** `SE1_*.csv`, `SE2_*.csv`
   - **Opcionais:** `SA1`, `SA3`, `SA6`, `FRV`, `SED` (nome de vendedor/gerente, região, cobrador, carteira, natureza)
3. Use os filtros: período, vendedor, gerente, cobrador, usuário de cobrança, região, UF, carteira e filial.

Os arquivos são lidos só no navegador. Nada é enviado a servidor e nenhum dado fica no repositório (`.gitignore` bloqueia `*.csv`).

## Estrutura
| Arquivo | Função |
|---|---|
| `index.html` | Layout e estilos |
| `js/protheus.js` | Lê os CSV do Protheus e monta as bases. **Configurações no topo** (filiais, tipos de título, regiões) |
| `js/calculos.js` | Indicadores: carteira, vencido, % inadimplência, PMR, PMP, aging etc. |
| `js/graficos.js` | Gráficos (d3.js) |
| `js/filtros.js` | Filtros e abas |
| `js/shim.js` | Mini-runtime que liga cálculos, filtros e gráficos |
| `supabase/schema.sql` | Tabelas para a futura versão com Supabase |

## Regras de cálculo
- **Receber:** tipos NF, FT, CH, DP, RC (sem NCC e RA). Vencido = saldo com vencimento real anterior à data-base.
- **Pagar:** tipos NF, RC, TX, ISS, INS, DP, FT (sem PA, NDF e PR), emitidos desde 2025 ou em aberto.
- **PMR / PMP:** média de dias entre emissão e baixa, ponderada pelo valor baixado no período.
- **Data-base:** maior data de emissão do SE1.

## Publicar no GitHub Pages
1. GitHub → **New repository** → nome `painel-financeiro` → Create.
2. **Add file → Upload files** → arraste o conteúdo desta pasta → Commit.
3. **Settings → Pages** → Source: *Deploy from a branch* → `main` / `root` → Save.
4. Em 1–2 minutos o painel fica em `https://SEU-USUARIO.github.io/painel-financeiro/`.

> Pages em repositório privado exige plano pago do GitHub. Como o repositório não tem dados, ele pode ser público.

## Modo Supabase (com login)
1. Em `js/config.js`, cole a chave **anon public** (Supabase → Project Settings → API). Nunca a `service_role`.
2. O painel abre com tela de login (usuários criados em Supabase → Authentication → Users) e lê as tabelas `receber` e `pagar`.
3. Sem chave configurada, o painel volta ao modo de carga manual de CSV.

### Atualizar os dados
1. SQL Editor: `truncate table receber, pagar restart identity;`
2. Gere os CSV tratados no painel (botão **Carregar CSV do Protheus manualmente** → **Baixar bases tratadas**).
3. Table Editor → Import data from CSV em cada tabela.

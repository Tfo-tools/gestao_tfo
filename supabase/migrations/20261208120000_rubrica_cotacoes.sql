-- Comparativo de cotações por rúbrica (Fomento / FAPES).
--
-- Contexto: hoje a "cotação" no app é só o PDF anexado à rúbrica
-- (programa_rubrica_anexos, tipo='cotacao'). O VALOR de cada proposta, por
-- fornecedor, não ficava em lugar nenhum — vivia numa tabela montada no chat.
-- Esta tabela guarda esse comparativo (rúbrica × fornecedor) para consulta na
-- tela /fomento/[id]/cotacoes.
--
-- Teto NÃO é guardado aqui: vem ao vivo de programa_linhas_previstas.valor
-- (somado por rubrica_id), para nunca divergir do orçamento aprovado.
--
-- RLS ligada sem policy: leitura/escrita só pelo serviço (service role), como
-- já é feito com as cotações em cotacao-actions.ts. Idempotente.
-- Revisar/aplicar com a Rayssa.

create table if not exists public.rubrica_cotacoes (
  id uuid primary key default gen_random_uuid(),
  programa_id uuid not null references public.programas_investimento(id) on delete cascade,
  rubrica_id uuid not null references public.programa_rubricas(id) on delete cascade,
  rfq_codigo text,            -- nº da solicitação de cotação, p/ ordenar e rotular (ex.: '01', '07')
  rubrica_curta text,         -- rótulo curto na tela (ex.: 'Eng. dados', 'QA', 'Motor')
  fornecedor text not null,   -- ex.: 'Jobz', 'P. Criativa', 'Base2', 'GlobalSys'
  valor numeric,              -- null quando não há proposta comparável (em análise / declinou / sem proposta)
  periodicidade text not null default 'total'
    check (periodicidade in ('total', 'mensal')),  -- 'mensal' = modelo por mês, não comparável ao teto total
  status text not null default 'proposta'
    check (status in ('proposta', 'em_analise', 'declinou', 'sem_proposta')),
  observacao text,
  ordem int not null default 0,  -- ordem da coluna do fornecedor na tela
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rubrica_cotacoes_programa_idx on public.rubrica_cotacoes(programa_id);
create index if not exists rubrica_cotacoes_rubrica_idx on public.rubrica_cotacoes(rubrica_id);

alter table public.rubrica_cotacoes enable row level security;

comment on table public.rubrica_cotacoes is
  'Comparativo de cotações por rúbrica (valor por fornecedor) para a tela /fomento/[id]/cotacoes. Teto vem de programa_linhas_previstas; aqui só os valores das propostas. RLS fechada: acesso via service role.';

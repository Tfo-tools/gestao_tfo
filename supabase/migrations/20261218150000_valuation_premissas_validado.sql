-- Validação de premissas de valuation na própria tela (editor guiado).
-- Em vez de depender do texto "[a validar]" em observacoes, uma coluna booleana marca
-- se a sócia já confirmou aquele benchmark, com autor e data.

alter table valuation_premissas
  add column if not exists validado boolean not null default false,
  add column if not exists validado_por uuid references auth.users(id),
  add column if not exists validado_em timestamptz;

-- Backfill: o que não traz o marcador "[a validar]" nasce como já validado (são rótulos
-- descritivos, não benchmarks pendentes); o que traz o marcador fica pendente.
update valuation_premissas
set validado = case
  when coalesce(observacoes, '') ilike '%[a validar%' then false
  else true
end
where validado = false;

-- Comparativo de cotações: novo status 'nao_contratar'.
--
-- Rúbrica que fica na tela só para compor o total do orçamento, mas que a
-- decisão é NÃO contratar (ex.: Assessoria técnica). A linha aparece com o
-- teto; as colunas de fornecedor dão lugar a um aviso único "não vamos
-- contratar". Idempotente.

alter table public.rubrica_cotacoes drop constraint if exists rubrica_cotacoes_status_check;
alter table public.rubrica_cotacoes add constraint rubrica_cotacoes_status_check
  check (status in ('proposta', 'em_analise', 'declinou', 'sem_proposta', 'nao_contratar'));

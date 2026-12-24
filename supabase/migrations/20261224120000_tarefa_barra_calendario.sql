-- Barra (linha do tempo) da tarefa no Google Calendar.
-- Além do evento do dia do prazo, a tarefa com aviso ligado passa a ter um segundo evento: uma
-- barra de dia inteiro que se estende do início (data_inicio, ou a data de criação) até o prazo —
-- aparece como faixa no topo do calendário, sem ocupar horário. O id desse evento fica guardado
-- pra atualizar/remover quando a tarefa muda de prazo/início, é concluída, perde a flag ou é apagada.

alter table public.tarefas
  add column if not exists google_evento_barra_id text;

comment on column public.tarefas.google_evento_barra_id is
  'Id do evento de dia inteiro (barra início→prazo) no Google Calendar compartilhado — para atualizar/remover quando a tarefa muda.';

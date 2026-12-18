-- Aviso de vencimento no Google Calendar a partir da tarefa.
-- Flag por tarefa: quando ligada e há prazo, cria um lembrete (evento) no Google Calendar
-- compartilhado (contato@) no dia do vencimento. O id do evento fica guardado pra atualizar
-- ou remover quando a tarefa muda de prazo, é concluída, perde a flag ou é apagada.

alter table public.tarefas
  add column if not exists avisar_vencimento boolean not null default false,
  add column if not exists google_evento_lembrete_id text;

comment on column public.tarefas.avisar_vencimento is
  'Quando true e há prazo, cria um lembrete de vencimento no Google Calendar compartilhado (contato@) no dia do prazo.';
comment on column public.tarefas.google_evento_lembrete_id is
  'Id do evento de lembrete no Google Calendar compartilhado — para atualizar/remover quando a tarefa muda.';

import {
  atualizarEventoBarraTarefa,
  atualizarEventoLembreteTarefa,
  criarEventoBarraTarefa,
  criarEventoLembreteTarefa,
  obterAccessTokenValido,
  removerEventoBarraTarefa,
  removerEventoLembreteTarefa,
} from "./google-calendar";

/**
 * Mantém o lembrete de vencimento de uma tarefa em dia no Google Calendar compartilhado (contato@).
 *
 * Regra: há lembrete quando a flag `avisar_vencimento` está ligada, existe `prazo` e a tarefa não
 * está feita. Fora disso, o lembrete é removido. Tudo é tolerante a falha — uma indisponibilidade
 * do Google nunca pode impedir de salvar a tarefa (quem chama ignora o retorno).
 *
 * Quando o Google ainda não está conectado, criar devolve null e nada é gravado: o lembrete nasce
 * depois, na próxima vez que a tarefa for tocada ou na varredura diária do cron, assim que a conta
 * for conectada (a tela de Tarefas avisa quando há flag ligada e Google desconectado).
 */

type TarefaLembrete = {
  id: string;
  titulo: string;
  prazo: string | null;
  data_inicio: string | null;
  created_at: string | null;
  status: string;
  avisar_vencimento: boolean | null;
  google_evento_lembrete_id: string | null;
  google_evento_barra_id: string | null;
};

const COLUNAS = "id, titulo, prazo, data_inicio, created_at, status, avisar_vencimento, google_evento_lembrete_id, google_evento_barra_id";

/** Onde a barra (dia inteiro) começa: a data de início da tarefa, senão o dia em que foi criada;
 * nunca depois do prazo (barra inválida), caso em que vira uma barra de um dia só. */
function inicioBarra(t: TarefaLembrete): string {
  const base = t.data_inicio || (t.created_at ?? "").slice(0, 10) || t.prazo!;
  return base > t.prazo! ? t.prazo! : base;
}

/**
 * Reconcilia UM evento (o do prazo ou a barra): atualiza se já existe (mantém o id em "ok"/"erro",
 * recria só em "sumiu"), senão cria. Devolve o id resultante (o antigo se nada deu pra criar).
 */
async function reconciliarEvento(
  idAtual: string | null,
  atualizar: () => Promise<"ok" | "sumiu" | "erro">,
  criar: () => Promise<string | null>,
): Promise<string | null> {
  if (idAtual) {
    const r = await atualizar();
    if (r !== "sumiu") return idAtual;
  }
  return (await criar()) ?? idAtual;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function aplicar(supabase: any, t: TarefaLembrete): Promise<void> {
  const deveTer = !!t.avisar_vencimento && !!t.prazo && t.status !== "feito";

  // Dois eventos: o do prazo (compromisso 9:00, com os dois avisos) e a barra (dia inteiro). Cada um
  // guarda o próprio id; "erro" transitório mantém o id e não recria, só "sumiu" recria.
  let lembreteId = t.google_evento_lembrete_id;
  let barraId = t.google_evento_barra_id;

  if (deveTer) {
    const entrada = { titulo: t.titulo, data: t.prazo! };
    lembreteId = await reconciliarEvento(
      t.google_evento_lembrete_id,
      () => atualizarEventoLembreteTarefa(t.google_evento_lembrete_id!, entrada),
      () => criarEventoLembreteTarefa(entrada),
    );
    const entradaBarra = { titulo: t.titulo, inicio: inicioBarra(t), prazo: t.prazo! };
    barraId = await reconciliarEvento(
      t.google_evento_barra_id,
      () => atualizarEventoBarraTarefa(t.google_evento_barra_id!, entradaBarra),
      () => criarEventoBarraTarefa(entradaBarra),
    );
  } else {
    if (t.google_evento_lembrete_id) {
      await removerEventoLembreteTarefa(t.google_evento_lembrete_id);
      lembreteId = null;
    }
    if (t.google_evento_barra_id) {
      await removerEventoBarraTarefa(t.google_evento_barra_id);
      barraId = null;
    }
  }

  if (lembreteId !== t.google_evento_lembrete_id || barraId !== t.google_evento_barra_id) {
    await supabase.from("tarefas").update({ google_evento_lembrete_id: lembreteId, google_evento_barra_id: barraId }).eq("id", t.id);
  }
}

/** Reconcilia o lembrete de UMA tarefa. Chamada pelas actions depois de criar/editar/mudar
 * status/mudar prazo. Nunca lança. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function sincronizarLembreteTarefa(supabase: any, tarefaId: string): Promise<void> {
  try {
    const { data } = await supabase.from("tarefas").select(COLUNAS).eq("id", tarefaId).maybeSingle();
    if (data) await aplicar(supabase, data as TarefaLembrete);
  } catch (e) {
    console.error("Lembrete de vencimento: falha ao sincronizar a tarefa", tarefaId, e);
  }
}

/** Remove no Google os lembretes das tarefas que vão ser apagadas (a linha some, não precisa
 * limpar o id). Chamada pela exclusão. Nunca lança. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function removerLembretesDasTarefas(supabase: any, tarefaIds: string[]): Promise<void> {
  if (tarefaIds.length === 0) return;
  try {
    const { data } = await supabase
      .from("tarefas")
      .select("google_evento_lembrete_id")
      .in("id", tarefaIds)
      .not("google_evento_lembrete_id", "is", null);
    for (const r of (data ?? []) as { google_evento_lembrete_id: string }[]) {
      await removerEventoLembreteTarefa(r.google_evento_lembrete_id);
    }
  } catch (e) {
    console.error("Lembrete de vencimento: falha ao remover lembretes das tarefas apagadas", e);
  }
}

/** Varredura diária: garante que todas as tarefas com a flag ligada estejam coerentes no Google
 * (cria as que faltam, atualiza prazo/título mudados em edição em lote, remove as já feitas ou sem
 * prazo). Só roda se a conta compartilhada estiver conectada. Nunca lança. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function reconciliarLembretesVencimento(supabase: any): Promise<{ ok: boolean; total: number }> {
  try {
    // Sem conta conectada não dá pra criar nada — evita varrer à toa.
    const token = await obterAccessTokenValido(null);
    if (!token) return { ok: false, total: 0 };
    const { data } = await supabase.from("tarefas").select(COLUNAS).eq("avisar_vencimento", true);
    const tarefas = (data ?? []) as TarefaLembrete[];
    for (const t of tarefas) await aplicar(supabase, t);
    return { ok: true, total: tarefas.length };
  } catch (e) {
    console.error("Lembrete de vencimento: falha na varredura diária", e);
    return { ok: false, total: 0 };
  }
}

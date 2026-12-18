import {
  atualizarEventoLembreteTarefa,
  criarEventoLembreteTarefa,
  obterAccessTokenValido,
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
  status: string;
  avisar_vencimento: boolean | null;
  google_evento_lembrete_id: string | null;
};

const COLUNAS = "id, titulo, prazo, status, avisar_vencimento, google_evento_lembrete_id";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function aplicar(supabase: any, t: TarefaLembrete): Promise<void> {
  const deveTer = !!t.avisar_vencimento && !!t.prazo && t.status !== "feito";

  if (deveTer) {
    const entrada = { titulo: t.titulo, data: t.prazo! };
    if (t.google_evento_lembrete_id) {
      const r = await atualizarEventoLembreteTarefa(t.google_evento_lembrete_id, entrada);
      // "ok": atualizado. "erro" (transitório/sem conexão): deixa como está, não recria (evita
      // duplicar); a próxima varredura tenta de novo. Só "sumiu" (apagado na mão) cai pra recriar.
      if (r !== "sumiu") return;
    }
    const novoId = await criarEventoLembreteTarefa(entrada);
    if (novoId && novoId !== t.google_evento_lembrete_id) {
      await supabase.from("tarefas").update({ google_evento_lembrete_id: novoId }).eq("id", t.id);
    }
    return;
  }

  if (t.google_evento_lembrete_id) {
    await removerEventoLembreteTarefa(t.google_evento_lembrete_id);
    await supabase.from("tarefas").update({ google_evento_lembrete_id: null }).eq("id", t.id);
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

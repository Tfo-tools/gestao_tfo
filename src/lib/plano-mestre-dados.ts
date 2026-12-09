import type { createClient } from "@/lib/supabase/server";
import type { Regra } from "@/lib/plano-mestre";

type Supa = Awaited<ReturnType<typeof createClient>>;

export type RegraComDetalhes = Regra & {
  plano_contas_id: string | null;
  como_cobram: string | null;
  observacoes: string | null;
};

/** Regras de custo com o código e o nome da conta do plano de contas. */
export async function carregarRegras(supabase: Supa): Promise<RegraComDetalhes[]> {
  const { data } = await supabase
    .from("pm_regras")
    .select(
      "id, nome, grupo, comportamento, parametros, data_inicio, data_fim, reajuste_anual_pct, origem, como_cobram, observacoes, e_folha, ativo, ordem, plano_contas_id, plano_contas(codigo, conta)",
    )
    .order("ordem");

  return (data ?? []).map((r) => {
    const pc = (Array.isArray(r.plano_contas) ? r.plano_contas[0] : r.plano_contas) as { codigo: string; conta: string } | null;
    return {
      id: r.id,
      nome: r.nome,
      grupo: r.grupo,
      comportamento: r.comportamento,
      parametros: r.parametros ?? {},
      data_inicio: r.data_inicio,
      data_fim: r.data_fim,
      reajuste_anual_pct: Number(r.reajuste_anual_pct ?? 0),
      origem: r.origem,
      como_cobram: r.como_cobram,
      observacoes: r.observacoes,
      e_folha: r.e_folha,
      ativo: r.ativo,
      ordem: r.ordem,
      plano_contas_id: r.plano_contas_id,
      codigo: pc?.codigo ?? null,
      conta: pc?.conta ?? null,
    };
  });
}

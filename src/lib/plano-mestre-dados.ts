import type { createClient } from "@/lib/supabase/server";
import type { ProgramaExecucao, Regra } from "@/lib/plano-mestre";
import { carregarOrcamentoTempo } from "@/lib/orcamento-tempo";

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
      "id, nome, grupo, comportamento, parametros, data_inicio, data_fim, reajuste_anual_pct, origem, como_cobram, observacoes, justificativa, e_folha, ativo, ordem, plano_contas_id, plano_contas(codigo, conta)",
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
      justificativa: r.justificativa ?? null,
      e_folha: r.e_folha,
      ativo: r.ativo,
      ordem: r.ordem,
      plano_contas_id: r.plano_contas_id,
      codigo: pc?.codigo ?? null,
      conta: pc?.conta ?? null,
    };
  });
}

export type ProdutoRegistro = { id: string; nome: string; config: import("@/lib/plano-mestre").ProdutoConfig };

/** Produto da TFO (Service as a Software): configuração única que todos os cenários usam. */
export async function carregarProduto(supabase: Supa): Promise<ProdutoRegistro | null> {
  const { data } = await supabase.from("pm_produto").select("id, nome, config").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  return { id: data.id, nome: data.nome, config: data.config };
}

/** Programas cadastrados em Captação de Investimentos e Fomentos, com as parcelas que entram no caixa. */
export async function carregarProgramasCaptacao(
  supabase: Supa,
): Promise<{ id: string; nome: string; tipo: string; parcelas: { mes: string; valor: number }[] }[]> {
  const [{ data: programas }, { data: parcelas }] = await Promise.all([
    supabase.from("programas_investimento").select("id, nome, tipo").order("created_at"),
    supabase.from("parcelas_investimento").select("programa_id, valor, data_prevista, entra_no_caixa").order("data_prevista"),
  ]);
  return (programas ?? []).map((p) => ({
    id: p.id,
    nome: p.nome,
    tipo: String(p.tipo),
    parcelas: (parcelas ?? [])
      .filter((x) => x.programa_id === p.id && x.entra_no_caixa !== false && x.data_prevista)
      .map((x) => ({ mes: String(x.data_prevista).slice(0, 7), valor: Number(x.valor ?? 0) })),
  }));
}

/** Parâmetros tributários de Configurações (lucro presumido e reforma); o que faltar usa o padrão. */
export async function carregarTributos(supabase: Supa) {
  const { parametrosTributariosDe } = await import("@/lib/impostos");
  const { data } = await supabase.from("parametros_tributarios").select("*").limit(1).maybeSingle();
  return parametrosTributariosDe(data as Record<string, unknown> | null);
}

/** Programas aprovados (com início de vigência): custo e aporte mês a mês, lidos da prestação de
 * contas — previsto, negociado ou realizado, o que valer em cada mês. Bolsa paga direto à pessoa
 * não entra (não passa pelo caixa). */
export async function carregarProgramasAprovados(supabase: Supa): Promise<ProgramaExecucao[]> {
  const { data: programas } = await supabase
    .from("programas_investimento")
    .select("id, nome, status, data_inicio_vigencia")
    .neq("status", "em_negociacao")
    .not("data_inicio_vigencia", "is", null);
  const out: ProgramaExecucao[] = [];
  for (const prog of programas ?? []) {
    const orc = await carregarOrcamentoTempo(supabase, prog.id);
    const custos: Record<string, number> = {};
    const aportes: Record<string, number> = {};
    const contrapartidas: Record<string, number> = {};
    const soma = (o: Record<string, number>, m: string, v: number) => (o[m] = Math.round(((o[m] ?? 0) + v) * 100) / 100);
    for (const l of orc.linhas) {
      l.meses.forEach((c, i) => {
        const mes = orc.meses[i];
        if (!c.val) return;
        soma(custos, mes, c.val);
        soma(l.contrapartida ? contrapartidas : aportes, mes, c.val);
      });
    }
    out.push({ id: prog.id, nome: nomeCurto(prog.nome), custos, aportes, contrapartidas });
  }
  return out;
}

function nomeCurto(nome: string): string {
  return /centelha/i.test(nome) ? "Centelha" : nome;
}

/** Tudo o que a simulação precisa além das premissas do cenário. */
export async function carregarContextoPlano(supabase: Supa) {
  const [regras, produto, tributos, programasAprovados] = await Promise.all([
    carregarRegras(supabase),
    carregarProduto(supabase),
    carregarTributos(supabase),
    carregarProgramasAprovados(supabase),
  ]);
  return { regras, produto, tributos, programasAprovados };
}

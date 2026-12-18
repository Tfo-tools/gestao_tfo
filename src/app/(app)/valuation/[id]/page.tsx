import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { type EstagioValuation, type MetodoValuation, type Premissa } from "@/lib/valuation";
import { RodadaCliente, type MetodoSalvo, type Plano } from "./rodada-cliente";
import type { ArrAno } from "./metodo-vcm";

export const dynamic = "force-dynamic";

/** ARR por ano (MRR do mês mais recente de cada ano × 12, produtos somados) de um conjunto de linhas. */
function calcularArrPorAno(sim: { mes_referencia: string; mrr: number | null }[]): ArrAno[] {
  const mesMaisRecenteDoAno = new Map<number, string>();
  const somaMrrMes = new Map<string, number>();
  for (const r of sim) {
    const mes = r.mes_referencia.slice(0, 7);
    const ano = Number(mes.slice(0, 4));
    const prev = mesMaisRecenteDoAno.get(ano);
    if (!prev || mes > prev) mesMaisRecenteDoAno.set(ano, mes);
    somaMrrMes.set(mes, (somaMrrMes.get(mes) ?? 0) + Number(r.mrr ?? 0));
  }
  return [...mesMaisRecenteDoAno.entries()]
    .map(([ano, mes]) => ({ ano, arr: (somaMrrMes.get(mes) ?? 0) * 12 }))
    .sort((a, b) => a.ano - b.ano);
}

export default async function RodadaValuationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = user
    ? await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle()
    : { data: null };
  if (perfil?.papel !== "socia") redirect("/");

  const [{ data: rodada }, { data: metodosRaw }, { data: premissasRaw }, { data: cenariosRaw }] = await Promise.all([
    supabase.from("valuation_rodadas").select("*").eq("id", id).single(),
    supabase.from("valuation_metodos").select("metodo, valor, peso, incluir, observacoes, entradas").eq("rodada_id", id),
    supabase.from("valuation_premissas").select("*").eq("ativo", true),
    supabase.from("cenarios").select("id, nome, is_base").order("is_base", { ascending: false }).order("nome"),
  ]);

  // Planos disponíveis (cenários) com o ARR projetado de cada um — número do plano, nunca estimado aqui.
  const cenarios = (cenariosRaw ?? []) as { id: string; nome: string; is_base: boolean }[];
  let planos: Plano[] = [];
  if (cenarios.length > 0) {
    const { data: sim } = await supabase
      .from("simulacao_mensal")
      .select("cenario_id, mes_referencia, mrr")
      .in(
        "cenario_id",
        cenarios.map((c) => c.id),
      );
    const porCenario = new Map<string, { mes_referencia: string; mrr: number | null }[]>();
    for (const r of (sim ?? []) as { cenario_id: string; mes_referencia: string; mrr: number | null }[]) {
      const l = porCenario.get(r.cenario_id) ?? [];
      l.push({ mes_referencia: r.mes_referencia, mrr: r.mrr });
      porCenario.set(r.cenario_id, l);
    }
    planos = cenarios.map((c) => ({
      id: c.id,
      nome: c.nome,
      isBase: c.is_base,
      arrPorAno: calcularArrPorAno(porCenario.get(c.id) ?? []),
    }));
  }

  if (!rodada) {
    return (
      <div>
        <p className="text-[13px] text-text-muted">Rodada não encontrada.</p>
        <Link href="/valuation" className="text-[12.5px] text-primary-deep">
          ← Voltar para Valuation
        </Link>
      </div>
    );
  }

  const metodos: MetodoSalvo[] = ((metodosRaw ?? []) as MetodoSalvo[]).map((m) => ({
    metodo: m.metodo as MetodoValuation,
    valor: m.valor == null ? null : Number(m.valor),
    peso: Number(m.peso ?? 1),
    incluir: m.incluir,
    observacoes: m.observacoes ?? null,
    entradas: m.entradas ?? {},
  }));
  const premissas = ((premissasRaw ?? []) as Premissa[]).map((p) => ({ ...p, valor: Number(p.valor) }));

  // Plano ativo: o salvo na rodada (cenario_id), senão o Base, senão o primeiro.
  const planoAtivoId =
    (rodada.cenario_id && planos.find((p) => p.id === rodada.cenario_id)?.id) ||
    planos.find((p) => p.isBase)?.id ||
    planos[0]?.id ||
    null;

  return (
    <div className="flex flex-col gap-5">
      <div className="mb-1">
        <Link href="/valuation" className="text-[12.5px] text-text-muted">
          ← Valuation
        </Link>
      </div>

      <RodadaCliente
        rodadaId={rodada.id}
        titulo={rodada.titulo}
        estagio={rodada.estagio as EstagioValuation}
        metodosSalvos={metodos}
        premissas={premissas}
        planos={planos}
        planoAtivoId={planoAtivoId}
        anoReferencia={Number(rodada.data_referencia.slice(0, 4))}
      />
    </div>
  );
}

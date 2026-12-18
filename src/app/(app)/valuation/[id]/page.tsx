import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROTULO_ESTAGIO, type EstagioValuation, type MetodoValuation, type Premissa } from "@/lib/valuation";
import { RodadaCliente, type MetodoSalvo } from "./rodada-cliente";

export const dynamic = "force-dynamic";

function formatData(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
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

  const [{ data: rodada }, { data: metodosRaw }, { data: premissasRaw }, { data: cenarioBase }] = await Promise.all([
    supabase.from("valuation_rodadas").select("*").eq("id", id).single(),
    supabase.from("valuation_metodos").select("metodo, valor, peso, incluir, observacoes, entradas").eq("rodada_id", id),
    supabase.from("valuation_premissas").select("*").eq("ativo", true),
    supabase.from("cenarios").select("id").eq("is_base", true).maybeSingle(),
  ]);

  // ARR projetado por ano (dezembro/último mês × 12) do cenário Base — número do plano, nunca estimado aqui.
  let arrPorAno: { ano: number; arr: number }[] = [];
  if (cenarioBase?.id) {
    const { data: sim } = await supabase
      .from("simulacao_mensal")
      .select("mes_referencia, mrr")
      .eq("cenario_id", cenarioBase.id);
    const ultimoMrrDoAno = new Map<number, { mes: string; mrr: number }>();
    for (const r of (sim ?? []) as { mes_referencia: string; mrr: number | null }[]) {
      const mes = r.mes_referencia.slice(0, 7);
      const ano = Number(mes.slice(0, 4));
      const prev = ultimoMrrDoAno.get(ano);
      const mrr = Number(r.mrr ?? 0);
      if (!prev || mes > prev.mes) ultimoMrrDoAno.set(ano, { mes, mrr });
      else if (mes === prev.mes) ultimoMrrDoAno.set(ano, { mes, mrr: prev.mrr + mrr });
    }
    // soma do MRR dentro do mês mais recente de cada ano (produtos somados)
    const somaMrrMes = new Map<string, number>();
    for (const r of (sim ?? []) as { mes_referencia: string; mrr: number | null }[]) {
      const mes = r.mes_referencia.slice(0, 7);
      somaMrrMes.set(mes, (somaMrrMes.get(mes) ?? 0) + Number(r.mrr ?? 0));
    }
    arrPorAno = [...ultimoMrrDoAno.entries()]
      .map(([ano, { mes }]) => ({ ano, arr: (somaMrrMes.get(mes) ?? 0) * 12 }))
      .sort((a, b) => a.ano - b.ano);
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

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-2">
          <Link href="/valuation" className="text-[12.5px] text-text-muted">
            ← Valuation
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-[22px] font-semibold">{rodada.titulo}</h1>
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-medium text-primary-deep">
            {ROTULO_ESTAGIO[rodada.estagio as EstagioValuation] ?? rodada.estagio}
          </span>
        </div>
        <p className="mt-1 text-[12.5px] text-text-muted">Referência: {formatData(rodada.data_referencia)}</p>
      </div>

      <RodadaCliente
        rodadaId={rodada.id}
        estagio={rodada.estagio as EstagioValuation}
        metodosSalvos={metodos}
        premissas={premissas}
        arrPorAno={arrPorAno}
        anoReferencia={Number(rodada.data_referencia.slice(0, 4))}
      />
    </div>
  );
}

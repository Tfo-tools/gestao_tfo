import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { aplicarProduto, calcularIndicadores, indicadoresPorAno, normalizarPremissas, simularPlano } from "@/lib/plano-mestre";
import { carregarContextoPlano } from "@/lib/plano-mestre-dados";
import { PainelIndicadores } from "../cenarios/[id]/paineis";
import { ComparativoCenarios } from "./comparativo";

export default async function IndicadoresPlanosPage({ searchParams }: { searchParams: Promise<{ cenario?: string }> }) {
  const { cenario } = await searchParams;
  const supabase = await createClient();
  const [{ data: planos }, ctx] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, is_base, premissas").order("created_at"),
    carregarContextoPlano(supabase),
  ]);
  const lista = planos ?? [];
  if (lista.length === 0) {
    return (
      <p className="text-sm text-text-muted">
        Nenhum cenário ainda. <Link href="/planos/cenarios">Crie o primeiro</Link>.
      </p>
    );
  }
  const calculados = lista.map((pl) => {
    const p = aplicarProduto(normalizarPremissas(pl.premissas), ctx.produto?.config);
    const r = simularPlano(p, ctx.regras, ctx.tributos, ctx.programasAprovados, ctx.cambio);
    return { pl, p, r, ind: calcularIndicadores(r, p) };
  });
  const atual = calculados.find((x) => x.pl.id === cenario) ?? calculados.find((x) => x.pl.is_base) ?? calculados[0];

  return (
    <div className="max-w-[1180px]">
      <h1 className="font-heading text-[22px] font-semibold">Indicadores</h1>
      <p className="mt-1 text-[13px] text-text-muted">Para apresentar a investidores: escolha o cenário. O comparativo entre cenários fica logo abaixo.</p>
      <div className="mt-3 mb-5 flex flex-wrap gap-2 text-xs">
        {lista.map((x) => (
          <Link
            key={x.id}
            href={`/planos/indicadores?cenario=${x.id}`}
            className={`rounded-md px-3 py-1.5 no-underline ${x.id === atual.pl.id ? "bg-wine-deep text-white" : "border border-border bg-surface text-text"}`}
          >
            {x.nome}
          </Link>
        ))}
      </div>
      <section className="mb-5 rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-4 font-heading text-[15px] font-semibold">{atual.pl.nome}</h2>
        <PainelIndicadores ind={atual.ind} anos={indicadoresPorAno(atual.r)} />
        <Link href={`/planos/cenarios/${atual.pl.id}`} className="mt-3 inline-block text-xs font-medium">
          Abrir o cenário →
        </Link>
      </section>
      <section id="comparativo" className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-4 font-heading text-[15px] font-semibold">Comparativo de cenários</h2>
        <ComparativoCenarios linhas={calculados} />
      </section>
    </div>
  );
}

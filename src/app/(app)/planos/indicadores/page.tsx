import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { aplicarProduto, calcularIndicadores, indicadoresPorAno, normalizarPremissas, simularPlano } from "@/lib/plano-mestre";
import { carregarProduto, carregarRegras, carregarTributos } from "@/lib/plano-mestre-dados";
import { PainelIndicadores } from "../cenarios/[id]/paineis";

export default async function IndicadoresPlanosPage({ searchParams }: { searchParams: Promise<{ cenario?: string }> }) {
  const { cenario } = await searchParams;
  const supabase = await createClient();
  const [{ data: planos }, regras, produto, tributos] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, is_base, premissas").order("created_at"),
    carregarRegras(supabase),
    carregarProduto(supabase),
    carregarTributos(supabase),
  ]);
  const lista = planos ?? [];
  const atual = lista.find((x) => x.id === cenario) ?? lista.find((x) => x.is_base) ?? lista[0];

  if (!atual) {
    return (
      <p className="text-sm text-text-muted">
        Nenhum cenário ainda. <Link href="/planos/cenarios">Crie o primeiro</Link>.
      </p>
    );
  }

  const p = aplicarProduto(normalizarPremissas(atual.premissas), produto?.config);
  const r = simularPlano(p, regras, tributos);
  const ind = calcularIndicadores(r, p);

  return (
    <div className="max-w-[1180px]">
      <h1 className="font-heading text-[22px] font-semibold">Indicadores — {atual.nome}</h1>
      <div className="mt-3 mb-6 flex flex-wrap gap-2 text-xs">
        {lista.map((x) => (
          <Link
            key={x.id}
            href={`/planos/indicadores?cenario=${x.id}`}
            className={`rounded-md px-3 py-1.5 no-underline ${x.id === atual.id ? "bg-wine-deep text-white" : "border border-border bg-surface text-text"}`}
          >
            {x.nome}
          </Link>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-surface p-5">
        <PainelIndicadores ind={ind} anos={indicadoresPorAno(r)} />
      </div>
      <Link href={`/planos/cenarios/${atual.id}`} className="mt-3 inline-block text-xs font-medium">
        Abrir o cenário →
      </Link>
    </div>
  );
}

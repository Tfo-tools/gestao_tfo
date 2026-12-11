import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { normalizarPremissas } from "@/lib/plano-mestre";
import { carregarContextoPlano } from "@/lib/plano-mestre-dados";
import { VendasEditor } from "./vendas-editor";

export default async function VendasPage({ searchParams }: { searchParams: Promise<{ cenario?: string }> }) {
  const { cenario } = await searchParams;
  const supabase = await createClient();
  const [{ data: planos }, ctx] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, is_base, premissas").order("created_at"),
    carregarContextoPlano(supabase),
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
  return (
    <div>
      <h1 className="font-heading text-[22px] font-semibold">Vendas</h1>
      <p className="mt-1 mb-4 max-w-[820px] text-[13px] text-text-muted">
        Como o cenário vende: testes, ritmo de crescimento, consultoria das sócias, assinatura direta e fases. Os custos e o resultado
        se recalculam a partir daqui.
      </p>
      <div className="mb-2 flex flex-wrap gap-2 text-xs">
        {lista.map((x) => (
          <Link
            key={x.id}
            href={`/planos/vendas?cenario=${x.id}`}
            className={`rounded-md px-3 py-1.5 no-underline ${x.id === atual.id ? "bg-wine-deep text-white" : "border border-border bg-surface text-text"}`}
          >
            {x.nome}
          </Link>
        ))}
      </div>
      <VendasEditor
        key={atual.id}
        id={atual.id}
        premissasIniciais={normalizarPremissas(atual.premissas)}
        regras={ctx.regras}
        produto={ctx.produto?.config ?? null}
        tributos={ctx.tributos}
        programasAprovados={ctx.programasAprovados}
        cambio={ctx.cambio}
      />
    </div>
  );
}

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { aplicarProduto, normalizarPremissas } from "@/lib/plano-mestre";
import { carregarContextoPlano } from "@/lib/plano-mestre-dados";
import { CustosGrade } from "./custos-grade";

function ordemCodigo(a: string, b: string) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
}

export default async function CustosPage({ searchParams }: { searchParams: Promise<{ cenario?: string }> }) {
  const { cenario } = await searchParams;
  const supabase = await createClient();
  const [{ data: planos }, ctx, { data: contas }] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, is_base, premissas").order("created_at"),
    carregarContextoPlano(supabase),
    supabase.from("plano_contas").select("id, codigo, conta, descricao, tipo").in("tipo", ["cogs", "opex"]),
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
  const contasOrdenadas = (contas ?? []).sort((a, b) => ordemCodigo(a.codigo, b.codigo));
  const premissas = normalizarPremissas(atual.premissas);

  return (
    <div>
      <h1 className="font-heading text-[22px] font-semibold">Custos</h1>
      <p className="mt-1 mb-4 max-w-[820px] text-[13px] text-text-muted">
        O cenário aberto linha a linha, na estrutura do plano de contas. Clique no grupo para ver as contas e na conta para ver e editar cada
        item. As regras valem para todos os cenários; os valores mudam com as vendas do cenário escolhido.
      </p>
      <div className="mb-5 flex flex-wrap gap-2 text-xs">
        {lista.map((x) => (
          <Link
            key={x.id}
            href={`/planos/custos?cenario=${x.id}`}
            className={`rounded-md px-3 py-1.5 no-underline ${x.id === atual.id ? "bg-wine-deep text-white" : "border border-border bg-surface text-text"}`}
          >
            {x.nome}
          </Link>
        ))}
      </div>
      <CustosGrade
        cenarioId={atual.id}
        premissas={premissas}
        premissasCalculo={aplicarProduto(premissas, ctx.produto?.config)}
        regras={ctx.regras}
        contas={contasOrdenadas}
        tributos={ctx.tributos}
        programasAprovados={ctx.programasAprovados}
        cambio={ctx.cambio}
      />
    </div>
  );
}

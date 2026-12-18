import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizarPremissas } from "@/lib/plano-mestre";
import { carregarContextoPlano, carregarProgramasCaptacao } from "@/lib/plano-mestre-dados";
import { PlanoEditor } from "./plano-editor";

export default async function CenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: plano }, ctx, programasCaptacao] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, descricao, is_base, premissas").eq("id", id).single(),
    carregarContextoPlano(supabase),
    carregarProgramasCaptacao(supabase),
  ]);
  if (!plano) notFound();

  return (
    <div>
      <div className="mb-2 text-xs text-text-muted">
        <Link href="/planos/cenarios">Cenários</Link> · <Link href={`/planos/vendas?cenario=${id}`}>Vendas</Link> ·{" "}
        <Link href={`/planos/custos?cenario=${id}`}>Custos</Link> · <Link href={`/planos/indicadores?cenario=${id}`}>Indicadores</Link>
      </div>
      <PlanoEditor
        id={plano.id}
        nomeInicial={plano.nome}
        isBase={plano.is_base}
        premissasIniciais={normalizarPremissas(plano.premissas)}
        regras={ctx.regras}
        produto={ctx.produto?.config ?? null}
        programasCaptacao={programasCaptacao}
        tributos={ctx.tributos}
        programasAprovados={ctx.programasAprovados}
        cambio={ctx.cambio}
      />
    </div>
  );
}

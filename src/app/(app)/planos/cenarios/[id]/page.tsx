import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizarPremissas } from "@/lib/plano-mestre";
import { carregarProduto, carregarProgramasCaptacao, carregarRegras, carregarTributos } from "@/lib/plano-mestre-dados";
import { PlanoEditor } from "./plano-editor";

export default async function CenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: plano }, regras, produto, programasCaptacao, tributos] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, descricao, is_base, premissas").eq("id", id).single(),
    carregarRegras(supabase),
    carregarProduto(supabase),
    carregarProgramasCaptacao(supabase),
    carregarTributos(supabase),
  ]);
  if (!plano) notFound();

  return (
    <div>
      <div className="mb-2 text-xs text-text-muted">
        <Link href="/planos/cenarios">Cenários</Link> · <Link href="/planos/produto">Produto</Link> · <Link href="/planos/custos">Custos</Link>
      </div>
      <PlanoEditor
        id={plano.id}
        nomeInicial={plano.nome}
        isBase={plano.is_base}
        premissasIniciais={normalizarPremissas(plano.premissas)}
        regras={regras}
        produto={produto?.config ?? null}
        programasCaptacao={programasCaptacao}
        tributos={tributos}
      />
    </div>
  );
}

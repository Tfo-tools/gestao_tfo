import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizarPremissas } from "@/lib/plano-mestre";
import { carregarRegras } from "@/lib/plano-mestre-dados";
import { PlanoEditor } from "./plano-editor";

export default async function PlanoMestreDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: plano }, regras] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, descricao, is_base, premissas").eq("id", id).single(),
    carregarRegras(supabase),
  ]);
  if (!plano) notFound();

  return (
    <div>
      <div className="mb-2 text-xs text-text-muted">
        <Link href="/plano-mestre">Plano mestre</Link> · <Link href="/plano-mestre/regras">Regras de custo</Link>
      </div>
      <PlanoEditor
        id={plano.id}
        nomeInicial={plano.nome}
        isBase={plano.is_base}
        premissasIniciais={normalizarPremissas(plano.premissas)}
        regras={regras}
      />
    </div>
  );
}

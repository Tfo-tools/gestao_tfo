import { createClient } from "@/lib/supabase/server";
import { carregarProduto } from "@/lib/plano-mestre-dados";
import { PREMISSAS_PADRAO } from "@/lib/plano-mestre";
import { ProdutoEditor } from "./produto-editor";

export default async function ProdutoPage() {
  const supabase = await createClient();
  const produto = await carregarProduto(supabase);

  if (!produto) {
    return <p className="text-sm text-text-muted">Produto não encontrado. Fale com a Zuzu para recriar a configuração.</p>;
  }

  const config = {
    descricao: produto.config.descricao ?? "",
    etapas: produto.config.etapas ?? [],
    valor_hora_consultoria: produto.config.valor_hora_consultoria ?? PREMISSAS_PADRAO.valor_hora_consultoria,
    horas: { ...PREMISSAS_PADRAO.horas, ...(produto.config.horas ?? {}) },
    portes: produto.config.portes?.length ? produto.config.portes : PREMISSAS_PADRAO.portes,
  };

  return <ProdutoEditor id={produto.id} nomeInicial={produto.nome} configInicial={config} />;
}

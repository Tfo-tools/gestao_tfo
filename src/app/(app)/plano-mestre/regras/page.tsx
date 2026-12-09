import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { carregarRegras } from "@/lib/plano-mestre-dados";
import { RegrasEditor } from "./regras-editor";

export default async function RegrasPage() {
  const supabase = await createClient();
  const [regras, { data: contas }] = await Promise.all([
    carregarRegras(supabase),
    supabase.from("plano_contas").select("id, codigo, conta, descricao, tipo").in("tipo", ["cogs", "opex"]).order("codigo"),
  ]);

  const contasOrdenadas = (contas ?? [])
    .filter((c) => c.codigo.split(".").length >= 3)
    .sort((a, b) => {
      const pa = a.codigo.split(".").map(Number);
      const pb = b.codigo.split(".").map(Number);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const d = (pa[i] ?? -1) - (pb[i] ?? -1);
        if (d !== 0) return d;
      }
      return 0;
    });

  return (
    <div className="max-w-[1180px]">
      <div className="mb-2 text-xs text-text-muted">
        <Link href="/plano-mestre">Plano mestre</Link>
      </div>
      <h1 className="font-heading text-[22px] font-semibold">Regras de custo</h1>
      <p className="mt-1 mb-6 max-w-[760px] text-[13px] text-text-muted">
        Cada linha de custo diz como ela cresce: fixa, em degraus por faturamento ou clientes, proporcional à receita, por unidade, por
        produtividade ou por cronograma. Configure uma vez com os valores de hoje e o plano calcula o resto sozinho, em qualquer versão.
      </p>
      <RegrasEditor regras={regras} contas={contasOrdenadas} />
    </div>
  );
}

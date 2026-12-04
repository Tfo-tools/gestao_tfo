import { createClient } from "@/lib/supabase/server";
import { EntradaTriagem } from "./entrada-triagem";

// Subir anexo pelo servidor (base64) cabe no corpo da função; sem limite curto demais.
export const maxDuration = 120;

export default async function CaixaDeEntradaPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  const { data: perfil } = user ? await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle() : { data: null };
  const papel = perfil?.papel ?? "socia";
  const podeDocumentos = papel !== "equipe" && papel !== "contabilidade";

  const [{ data: despesas }, { data: programas }, { data: rubricas }] = await Promise.all([
    supabase
      .from("despesas")
      .select("id, data_gasto, valor_total, descricao, programa_id, plano_contas:plano_contas_id(conta)")
      .eq("comprovado", false)
      .order("data_gasto", { ascending: false })
      .limit(120),
    supabase.from("programas_investimento").select("id, nome").order("nome"),
    supabase.from("programa_rubricas").select("id, nome, programa_id").order("nome"),
  ]);

  type DespesaRaw = {
    id: string;
    data_gasto: string;
    valor_total: number | string | null;
    descricao: string | null;
    programa_id: string | null;
    plano_contas: { conta: string } | { conta: string }[] | null;
  };

  const pendentes = ((despesas ?? []) as DespesaRaw[]).map((d) => {
    const pc = Array.isArray(d.plano_contas) ? d.plano_contas[0] : d.plano_contas;
    return {
      id: d.id,
      data_gasto: d.data_gasto,
      valor_total: Number(d.valor_total ?? 0),
      descricao: d.descricao,
      conta: pc?.conta ?? null,
      programa_id: d.programa_id,
    };
  });

  return (
    <EntradaTriagem
      pendentes={pendentes}
      programas={(programas ?? []) as { id: string; nome: string }[]}
      rubricas={(rubricas ?? []) as { id: string; nome: string; programa_id: string }[]}
      podeDocumentos={podeDocumentos}
    />
  );
}

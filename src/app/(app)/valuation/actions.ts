"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resultadoRodada, ROTULO_ESTAGIO, type EstagioValuation, type MetodoValuation } from "@/lib/valuation";

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

/** Recalcula o resultado da rodada (valor do método escolhido) a partir dos métodos marcados. */
async function recomputarRodada(supabase: SupabaseServer, rodadaId: string): Promise<void> {
  const { data } = await supabase.from("valuation_metodos").select("valor, incluir").eq("rodada_id", rodadaId);
  const metodos = ((data ?? []) as { valor: number | null; incluir: boolean }[]).map((m) => ({
    valor: m.valor == null ? null : Number(m.valor),
    incluir: m.incluir,
  }));
  const r = resultadoRodada(metodos);
  await supabase
    .from("valuation_rodadas")
    .update({
      faixa_min: r.min,
      faixa_max: r.max,
      valor_sintetico: r.valor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", rodadaId);
}

export async function criarRodada(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const estagio = String(formData.get("estagio") || "pre_seed") as EstagioValuation;
  const data_referencia = String(formData.get("data_referencia") || "").trim();

  // O nome é definido depois, ao salvar um método ("Salvar e nomear por método"). Na criação a rodada
  // recebe só um nome provisório pelo estágio e mês de referência, para aparecer na lista.
  const ref = data_referencia || new Date().toISOString().slice(0, 10);
  const d = new Date(`${ref}T00:00:00`);
  const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const titulo = `${ROTULO_ESTAGIO[estagio] ?? estagio} — ${meses[d.getMonth()]}/${d.getFullYear()}`;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("valuation_rodadas")
    .insert({
      titulo,
      estagio,
      ...(data_referencia ? { data_referencia } : {}),
      criado_por: user?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return;

  revalidatePath("/valuation");
  redirect(`/valuation/${data.id}`);
}

export async function excluirRodada(id: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("valuation_rodadas").delete().eq("id", id);
  revalidatePath("/valuation");
  redirect("/valuation");
}

/** Edita a rodada (título, estágio ou plano/cenário usado). Não redireciona. */
export async function atualizarRodada(
  id: string,
  patch: { titulo?: string; estagio?: EstagioValuation; cenario_id?: string | null },
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.titulo !== undefined) {
    const t = patch.titulo.trim();
    if (!t) return { error: "O título não pode ficar vazio." };
    update.titulo = t;
  }
  if (patch.estagio !== undefined) update.estagio = patch.estagio;
  if (patch.cenario_id !== undefined) update.cenario_id = patch.cenario_id;
  const { error } = await supabase.from("valuation_rodadas").update(update).eq("id", id);
  if (error) return { error: "Não foi possível atualizar a rodada." };
  revalidatePath(`/valuation/${id}`);
  revalidatePath("/valuation");
  return { error: null };
}

export type SalvarMetodoInput = {
  rodadaId: string;
  metodo: MetodoValuation;
  valor: number | null;
  peso?: number;
  incluir: boolean;
  observacoes: string | null;
  entradas?: Record<string, unknown>;
};

export async function salvarMetodo(input: SalvarMetodoInput): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase.from("valuation_metodos").upsert(
    {
      rodada_id: input.rodadaId,
      metodo: input.metodo,
      valor: input.valor,
      peso: input.peso ?? 1,
      incluir: input.incluir,
      observacoes: input.observacoes,
      entradas: input.entradas ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: "rodada_id,metodo" },
  );
  if (error) return { error: "Não foi possível salvar o método." };
  await recomputarRodada(supabase, input.rodadaId);
  revalidatePath(`/valuation/${input.rodadaId}`);
  revalidatePath("/valuation");
  return { error: null };
}

export type SalvarPremissaInput = { id: string; valor: number; fonte: string | null };

/** Salva um ou mais benchmarks e os marca como validados pela sócia (autor + data). */
export async function salvarPremissas(itens: SalvarPremissaInput[]): Promise<{ error: string | null }> {
  if (itens.length === 0) return { error: null };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const agora = new Date().toISOString();
  for (const item of itens) {
    const { error } = await supabase
      .from("valuation_premissas")
      .update({
        valor: item.valor,
        fonte: item.fonte,
        validado: true,
        validado_por: user?.id ?? null,
        validado_em: agora,
      })
      .eq("id", item.id);
    if (error) return { error: "Não foi possível salvar as premissas." };
  }
  revalidatePath("/valuation/premissas");
  revalidatePath("/valuation", "layout");
  return { error: null };
}

export async function removerMetodo(rodadaId: string, metodo: MetodoValuation): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase.from("valuation_metodos").delete().eq("rodada_id", rodadaId).eq("metodo", metodo);
  if (error) return { error: "Não foi possível remover o método." };
  await recomputarRodada(supabase, rodadaId);
  revalidatePath(`/valuation/${rodadaId}`);
  revalidatePath("/valuation");
  return { error: null };
}

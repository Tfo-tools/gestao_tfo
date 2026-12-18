"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PREMISSAS_PADRAO, type Premissas, type ParametrosRegra, type ProdutoConfig } from "@/lib/plano-mestre";
import { faltasParaGerar, normalizarRegras, premissasDoPrograma, type RegrasPrograma } from "@/lib/captacao";

export type AcaoEstado = { error: string | null; ok?: boolean };

export async function criarPlano(_prev: AcaoEstado, formData: FormData): Promise<AcaoEstado> {
  const nome = String(formData.get("nome") || "").trim();
  const descricao = String(formData.get("descricao") || "").trim() || null;
  const origem = String(formData.get("duplicar_de") || "") || null;
  if (!nome) return { error: "Dê um nome para o plano." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let premissas: Premissas = PREMISSAS_PADRAO;
  if (origem) {
    const { data } = await supabase.from("pm_planos").select("premissas").eq("id", origem).single();
    if (data?.premissas) premissas = data.premissas as Premissas;
  }
  // Associado a uma captação: aplica as regras do programa (parcelas, conversão, horizonte, evolução, crescimento).
  const programaId = String(formData.get("programa_id") || "") || null;
  if (programaId) {
    const { data: prog } = await supabase.from("programas_investimento").select("id, nome, tipo, regras, valor_proposto, valor_total").eq("id", programaId).single();
    if (!prog) return { error: "Captação não encontrada." };
    const regras = normalizarRegras(prog.regras as Partial<RegrasPrograma>, prog.tipo);
    // Sem valor nas regras, usa o valor proposto ou aprovado do programa.
    if (!regras.valor_planejado) regras.valor_planejado = Number(prog.valor_proposto ?? prog.valor_total) || null;
    const faltas = faltasParaGerar(regras);
    if (faltas.length) return { error: `Em Captações, preencha nas regras de ${prog.nome}: ${faltas.join(", ")}.` };
    premissas = premissasDoPrograma(premissas, { id: prog.id, nome: prog.nome }, regras);
  }
  const { count } = await supabase.from("pm_planos").select("id", { count: "exact", head: true });

  const { data: novo, error } = await supabase
    .from("pm_planos")
    .insert({
      nome,
      descricao,
      premissas,
      plano_origem_id: origem,
      is_base: (count ?? 0) === 0,
      created_by: user?.id ?? null,
    })
    .select("id")
    .single();

  if (error || !novo) return { error: "Não foi possível criar o plano." };
  revalidatePath("/planos/cenarios");
  redirect(`/planos/cenarios/${novo.id}`);
}

export async function salvarPremissas(id: string, premissas: Premissas, nome?: string): Promise<AcaoEstado> {
  const supabase = await createClient();
  const patch: Record<string, unknown> = { premissas, updated_at: new Date().toISOString() };
  if (nome && nome.trim()) patch.nome = nome.trim();
  const { error } = await supabase.from("pm_planos").update(patch).eq("id", id);
  if (error) return { error: "Não foi possível salvar o plano." };
  revalidatePath("/planos", "layout");
  return { error: null, ok: true };
}

export async function excluirPlano(id: string): Promise<AcaoEstado> {
  const supabase = await createClient();
  const { error } = await supabase.from("pm_planos").delete().eq("id", id);
  if (error) return { error: "Não foi possível excluir o plano." };
  revalidatePath("/planos/cenarios");
  return { error: null, ok: true };
}

export async function definirPlanoBase(id: string): Promise<AcaoEstado> {
  const supabase = await createClient();
  await supabase.from("pm_planos").update({ is_base: false }).neq("id", id);
  const { error } = await supabase.from("pm_planos").update({ is_base: true }).eq("id", id);
  if (error) return { error: "Não foi possível marcar como plano base." };
  revalidatePath("/planos/cenarios");
  return { error: null, ok: true };
}

export type RegraEntrada = {
  id?: string;
  plano_contas_id: string | null;
  nome: string;
  grupo: "estrutura" | "evolucao" | "programa";
  comportamento: string;
  parametros: ParametrosRegra;
  data_inicio: string | null;
  data_fim: string | null;
  reajuste_anual_pct: number;
  origem: "atual" | "premissa" | "lacuna";
  como_cobram: string | null;
  observacoes: string | null;
  justificativa: string | null;
  e_folha: boolean;
  ativo: boolean;
  ordem: number;
};

export async function salvarRegra(regra: RegraEntrada): Promise<AcaoEstado & { id?: string }> {
  if (!regra.nome.trim()) return { error: "Dê um nome para a linha." };
  const supabase = await createClient();
  const dados = { ...regra, nome: regra.nome.trim(), updated_at: new Date().toISOString() };
  delete (dados as { id?: string }).id;

  if (regra.id) {
    const { error } = await supabase.from("pm_regras").update(dados).eq("id", regra.id);
    if (error) return { error: "Não foi possível salvar a regra." };
    revalidatePath("/planos", "layout");
    return { error: null, ok: true, id: regra.id };
  }
  const { data, error } = await supabase.from("pm_regras").insert(dados).select("id").single();
  if (error || !data) return { error: "Não foi possível criar a regra." };
  revalidatePath("/planos", "layout");
  return { error: null, ok: true, id: data.id };
}

export async function excluirRegra(id: string): Promise<AcaoEstado> {
  const supabase = await createClient();
  const { error } = await supabase.from("pm_regras").delete().eq("id", id);
  if (error) return { error: "Não foi possível excluir a regra." };
  revalidatePath("/planos/custos");
  return { error: null, ok: true };
}

export async function salvarProduto(id: string, nome: string, config: ProdutoConfig): Promise<AcaoEstado> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("pm_produto")
    .update({ nome: nome.trim() || "Plataforma TFO", config, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { error: "Não foi possível salvar o produto." };
  revalidatePath("/planos", "layout");
  return { error: null, ok: true };
}

/** Medianas mais recentes do Boletim Focus (IPCA e câmbio), para comparar com as do plano. */
export async function buscarFocusAtual() {
  const { buscarFocus } = await import("@/lib/cambio");
  return buscarFocus();
}

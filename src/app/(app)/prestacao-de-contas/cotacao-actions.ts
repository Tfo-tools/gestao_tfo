"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { nomeArquivoSeguro } from "@/lib/nome-arquivo-seguro";

const BUCKET = "comprovantes";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function exigirEquipe(supabase: any): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Sessão expirada.";
  const { data: perfil } = await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle();
  const papel = perfil?.papel ?? "socia";
  if (papel !== "socia" && papel !== "equipe") return "Sem permissão.";
  return null;
}

/**
 * Prepara o upload da cotação: devolve uma URL assinada para o navegador subir o arquivo DIRETO no
 * Storage (sem passar pelo servidor — evita o limite de ~4,5 MB de corpo da Vercel). O nome vira
 * chave ASCII-segura aqui. Depois o cliente chama `registrarCotacao` para gravar o registro.
 */
export async function prepararCotacao(programaId: string, rubricaId: string, nomeArquivo: string): Promise<{ caminho: string; token: string } | { error: string }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  if (!programaId || !rubricaId) return { error: "Rúbrica não informada." };
  const admin = createAdminClient();
  const nome = nomeArquivoSeguro(nomeArquivo || "cotacao");
  const caminho = `cotacoes/${rubricaId}/${Date.now()}-${nome}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(caminho);
  if (error || !data) { console.error("prepararCotacao:", error); return { error: "Não consegui preparar o upload da cotação." }; }
  return { caminho: data.path, token: data.token };
}

/**
 * Sobe a cotação PELO SERVIDOR do app (mesma origem) e registra — confiável onde o upload
 * direto no Storage é bloqueado (rede/antivírus/extensão). Só para arquivos pequenos: o corpo
 * do server action tem limite ~4,5 MB na Vercel, então o cliente só chama isto até ~3 MB.
 */
export async function subirCotacaoServidor(programaId: string, rubricaId: string, arquivo: File): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  if (!programaId || !rubricaId || !arquivo) return { error: "Dados da cotação incompletos." };
  // Recebe o File direto (transportado como FormData pela server action) em vez de base64: string
  // base64 grande estoura o limite de arrays do React 19.2 ao decodificar os argumentos.
  const buffer = Buffer.from(await arquivo.arrayBuffer());
  if (!buffer.length) return { error: "Arquivo vazio." };
  const admin = createAdminClient();
  const nome = nomeArquivoSeguro(arquivo.name || "cotacao");
  const mime = arquivo.type || null;
  const caminho = `cotacoes/${rubricaId}/${Date.now()}-${nome}`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(caminho, buffer, { contentType: mime || undefined, upsert: false });
  if (upErr) { console.error("subirCotacaoServidor:", upErr); return { error: "Não consegui subir o arquivo no servidor." }; }
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await admin.from("programa_rubrica_anexos").insert({
    programa_id: programaId, rubrica_id: rubricaId, tipo: "cotacao",
    caminho, nome, mime, criado_por: user?.id ?? null,
  });
  if (error) { await admin.storage.from(BUCKET).remove([caminho]); return { error: "Subi o arquivo mas não consegui registrar a cotação." }; }
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

/** Grava o registro da cotação depois que o navegador subiu o arquivo via URL assinada. */
export async function registrarCotacao(programaId: string, rubricaId: string, caminho: string, nomeArquivo: string, mime: string | null): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  if (!programaId || !rubricaId || !caminho) return { error: "Dados da cotação incompletos." };
  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await admin.from("programa_rubrica_anexos").insert({
    programa_id: programaId, rubrica_id: rubricaId, tipo: "cotacao",
    caminho, nome: nomeArquivoSeguro(nomeArquivo || "cotacao"), mime, criado_por: user?.id ?? null,
  });
  if (error) { await admin.storage.from(BUCKET).remove([caminho]); return { error: "Subi o arquivo mas não consegui registrar a cotação." }; }
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

export async function removerCotacao(anexoId: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  const admin = createAdminClient();
  const { data: a } = await admin.from("programa_rubrica_anexos").select("caminho").eq("id", anexoId).maybeSingle();
  if (a?.caminho) await admin.storage.from(BUCKET).remove([a.caminho]);
  await admin.from("programa_rubrica_anexos").delete().eq("id", anexoId);
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

export async function urlCotacao(anexoId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data: a } = await admin.from("programa_rubrica_anexos").select("caminho").eq("id", anexoId).maybeSingle();
  if (!a?.caminho) return null;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(a.caminho, 60 * 10);
  return error ? null : data.signedUrl;
}

export type CotacaoAnexo = { id: string; nome: string | null };

/** Cotações por rúbrica de um programa (para a aba Orçamento). Leitura via serviço (RLS fechada). */
export async function carregarCotacoesPorRubrica(programaId: string): Promise<Record<string, CotacaoAnexo[]>> {
  const admin = createAdminClient();
  const { data } = await admin.from("programa_rubrica_anexos").select("id, rubrica_id, nome").eq("programa_id", programaId);
  const out: Record<string, CotacaoAnexo[]> = {};
  for (const a of (data ?? []) as { id: string; rubrica_id: string; nome: string | null }[]) {
    (out[a.rubrica_id] ??= []).push({ id: a.id, nome: a.nome });
  }
  return out;
}

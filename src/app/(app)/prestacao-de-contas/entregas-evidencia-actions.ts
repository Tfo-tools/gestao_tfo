"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { nomeArquivoSeguro } from "@/lib/nome-arquivo-seguro";

const BUCKET = "comprovantes";

/** Só sócia/equipe mexem na execução. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function exigirEquipe(supabase: any): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "Sessão expirada.";
  const { data: perfil } = await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle();
  const papel = perfil?.papel ?? "socia";
  if (papel !== "socia" && papel !== "equipe") return "Sem permissão para registrar entregas.";
  return null;
}

/**
 * Prepara o upload da evidência de entrega: URL assinada para o navegador subir DIRETO no Storage
 * (sem passar pelo servidor — evita o limite de ~4,5 MB da Vercel). Nome vira chave ASCII-segura.
 */
export async function prepararEntrega(atividadeId: string, rubricaId: string, nomeArquivo: string): Promise<{ caminho: string; token: string } | { error: string }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  if (!atividadeId || !rubricaId) return { error: "Atividade/rúbrica não informada." };
  const admin = createAdminClient();
  const nome = nomeArquivoSeguro(nomeArquivo || "evidencia");
  const caminho = `entregas/${atividadeId}/${rubricaId}/${Date.now()}-${nome}`;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(caminho);
  if (error || !data) { console.error("prepararEntrega:", error); return { error: "Não consegui preparar o upload da evidência." }; }
  return { caminho: data.path, token: data.token };
}

/**
 * Registra a entrega (fato gerador do pagamento) depois que o navegador subiu a evidência. A entrega
 * cai no slot (atividade, rúbrica, mês previsto) e o marcador vai para o mês real. Vários por mês ok.
 */
export async function registrarEntrega(args: {
  programaId: string; atividadeId: string; rubricaId: string; mesPrevisto: string; dataReal: string;
  valor: string | null; caminho: string; nome: string; mime: string | null;
}): Promise<{ error: string | null }> {
  const { programaId, atividadeId, rubricaId, mesPrevisto, dataReal, caminho, mime } = args;
  const valorRaw = String(args.valor || "").replace(/\./g, "").replace(",", ".");
  const valor = valorRaw ? Number(valorRaw) : null;
  if (!programaId || !atividadeId || !rubricaId || !/^\d{4}-\d{2}$/.test(mesPrevisto)) return { error: "Dados da entrega incompletos." };
  if (!dataReal) return { error: "Informe a data real da entrega." };
  if (valor !== null && (Number.isNaN(valor) || valor < 0)) return { error: "Valor inválido." };
  if (!caminho) return { error: "Evidência não enviada." };

  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };

  const admin = createAdminClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await admin.from("entregas").insert({
    programa_id: programaId,
    atividade_id: atividadeId,
    rubrica_id: rubricaId,
    mes_previsto: mesPrevisto,
    mes_real: dataReal.slice(0, 7),
    valor,
    evidencia_caminho: caminho,
    evidencia_nome: nomeArquivoSeguro(args.nome || "evidencia"),
    evidencia_mime: mime,
    criado_por: user?.id ?? null,
  });
  if (error) {
    await admin.storage.from(BUCKET).remove([caminho]);
    return { error: "Subi a evidência mas não consegui registrar a entrega." };
  }
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

/**
 * Sobe a evidência PELO SERVIDOR do app (mesma origem) e registra a entrega — confiável onde o
 * upload direto no Storage é bloqueado. Só para arquivos pequenos (~3 MB; limite de corpo da Vercel).
 */
export async function registrarEntregaServidor(args: {
  programaId: string; atividadeId: string; rubricaId: string; mesPrevisto: string; dataReal: string;
  valor: string | null; nome: string; mime: string | null; arquivo: File;
}): Promise<{ error: string | null }> {
  const { programaId, atividadeId, rubricaId, mesPrevisto, dataReal, mime, arquivo } = args;
  const valorRaw = String(args.valor || "").replace(/\./g, "").replace(",", ".");
  const valor = valorRaw ? Number(valorRaw) : null;
  if (!programaId || !atividadeId || !rubricaId || !/^\d{4}-\d{2}$/.test(mesPrevisto)) return { error: "Dados da entrega incompletos." };
  if (!dataReal) return { error: "Informe a data real da entrega." };
  if (valor !== null && (Number.isNaN(valor) || valor < 0)) return { error: "Valor inválido." };
  if (!arquivo) return { error: "Evidência não enviada." };
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  // Recebe o File direto (transportado como FormData) em vez de base64: string base64 grande
  // estoura o limite de arrays do React 19.2 ao decodificar os argumentos da server action.
  const buffer = Buffer.from(await arquivo.arrayBuffer());
  if (!buffer.length) return { error: "Arquivo vazio." };
  const admin = createAdminClient();
  const nome = nomeArquivoSeguro(args.nome || "evidencia");
  const caminho = `entregas/${atividadeId}/${rubricaId}/${Date.now()}-${nome}`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(caminho, buffer, { contentType: mime || undefined, upsert: false });
  if (upErr) { console.error("registrarEntregaServidor:", upErr); return { error: "Não consegui subir a evidência no servidor." }; }
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await admin.from("entregas").insert({
    programa_id: programaId, atividade_id: atividadeId, rubrica_id: rubricaId,
    mes_previsto: mesPrevisto, mes_real: dataReal.slice(0, 7), valor,
    evidencia_caminho: caminho, evidencia_nome: nome, evidencia_mime: mime, criado_por: user?.id ?? null,
  });
  if (error) { await admin.storage.from(BUCKET).remove([caminho]); return { error: "Subi a evidência mas não consegui registrar a entrega." }; }
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

/** Desfaz uma entrega: apaga a evidência e o registro — o slot volta a "pendente" no mês previsto. */
export async function removerEntrega(entregaId: string): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const erro = await exigirEquipe(supabase);
  if (erro) return { error: erro };
  const admin = createAdminClient();
  const { data: e } = await admin.from("entregas").select("evidencia_caminho").eq("id", entregaId).maybeSingle();
  if (e?.evidencia_caminho) await admin.storage.from(BUCKET).remove([e.evidencia_caminho]);
  await admin.from("entregas").delete().eq("id", entregaId);
  revalidatePath("/prestacao-de-contas");
  return { error: null };
}

/** Link temporário pra ver a evidência de uma entrega. */
export async function urlEvidenciaEntrega(entregaId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data: e } = await admin.from("entregas").select("evidencia_caminho").eq("id", entregaId).maybeSingle();
  if (!e?.evidencia_caminho) return null;
  const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(e.evidencia_caminho, 60 * 10);
  return error ? null : data.signedUrl;
}

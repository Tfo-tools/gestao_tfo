"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { nomeArquivoSeguro } from "@/lib/nome-arquivo-seguro";

const BUCKET = "comprovantes";

type TipoAnexoDespesa = "fatura" | "comprovante_pagamento";

function decodificar(dataBase64: string): Buffer | null {
  try {
    const b = Buffer.from(dataBase64, "base64");
    return b.length ? b : null;
  } catch {
    return null;
  }
}

/** Anexa um arquivo (comprovante ou fatura/NF) a uma despesa que JÁ existe. Mesma gravação do
 * Custos (bucket comprovantes + tabela anexos_despesa), mas recebendo o arquivo por base64 — o
 * jeito que a caixa de entrada entrega (upload pelo servidor, ~até 3 MB). */
export async function anexarEmDespesa(
  despesaId: string,
  tipo: TipoAnexoDespesa,
  nomeArquivo: string,
  mime: string | null,
  dataBase64: string,
): Promise<{ error: string | null }> {
  if (!despesaId) return { error: "Escolha a despesa." };
  if (tipo !== "fatura" && tipo !== "comprovante_pagamento") return { error: "Tipo de anexo inválido." };
  const buffer = decodificar(dataBase64);
  if (!buffer) return { error: "Arquivo vazio ou inválido." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sessão expirada." };

  const { data: despesa } = await supabase.from("despesas").select("id").eq("id", despesaId).maybeSingle();
  if (!despesa) return { error: "Despesa não encontrada." };

  const nome = nomeArquivoSeguro(nomeArquivo || "anexo");
  const path = `${despesaId}/${Date.now()}-${nome}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, buffer, { contentType: mime || undefined, upsert: false });
  if (upErr) return { error: "Não consegui subir o arquivo." };

  const { error } = await supabase.from("anexos_despesa").insert({
    despesa_id: despesaId,
    nome_arquivo: nome,
    caminho_arquivo: path,
    tipo_mime: mime,
    tamanho_bytes: buffer.length,
    tipo,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: "Subi o arquivo mas não consegui registrar o anexo." };
  }
  revalidatePath("/custos");
  return { error: null };
}

/** Cria um documento na área Documentos com o arquivo já anexado (recebido por base64). Mesma
 * gravação de documentos/actions (documentos_empresa + bucket comprovantes). */
export async function criarDocumentoEntrada(
  nome: string,
  nomeArquivo: string,
  mime: string | null,
  dataBase64: string,
): Promise<{ error: string | null }> {
  const titulo = String(nome || "").trim();
  if (!titulo) return { error: "Dê um nome pro documento." };
  const buffer = decodificar(dataBase64);
  if (!buffer) return { error: "Arquivo vazio ou inválido." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Sessão expirada." };

  const { data: doc, error: erroDoc } = await supabase.from("documentos_empresa").insert({ nome: titulo }).select("id").single();
  if (erroDoc || !doc) return { error: "Não foi possível criar o documento." };

  const nomeSeg = nomeArquivoSeguro(nomeArquivo || "documento");
  const path = `empresa/${doc.id}/${Date.now()}-${nomeSeg}`;
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, buffer, { contentType: mime || undefined, upsert: false });
  if (upErr) {
    revalidatePath("/documentos");
    return { error: "Documento criado, mas o arquivo não subiu." };
  }
  await supabase
    .from("documentos_empresa")
    .update({
      caminho_arquivo: path,
      nome_arquivo: nomeSeg,
      tipo_mime: mime,
      tamanho_bytes: buffer.length,
      atualizado_por: user.id,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", doc.id);
  revalidatePath("/documentos");
  return { error: null };
}

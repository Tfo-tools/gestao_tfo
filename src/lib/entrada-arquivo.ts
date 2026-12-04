// Transporte de 1 arquivo da CAIXA DE ENTRADA (/entrada) para a tela de destino
// (ex.: "nova despesa" no Custos), via sessionStorage. Guarda o arquivo como
// base64 e a tela de destino o consome na montagem. Tudo em try/catch porque o
// sessionStorage pode falhar (aba privada, cota, etc.) — nunca pode quebrar a tela.
import { fileParaBase64, LIMITE_UPLOAD_SERVIDOR } from "@/lib/arquivo-base64";

const CHAVE = "tfo:entrada:arquivo";

export type ArquivoEntrada = { nome: string; mime: string; base64: string };

/** Guarda o arquivo pra tela de destino ler. Devolve false se não coube / falhou. */
export async function guardarEntrada(file: File): Promise<boolean> {
  try {
    if (file.size > LIMITE_UPLOAD_SERVIDOR) return false;
    const base64 = await fileParaBase64(file);
    const reg: ArquivoEntrada = { nome: file.name || "documento", mime: file.type || "application/octet-stream", base64 };
    sessionStorage.setItem(CHAVE, JSON.stringify(reg));
    return true;
  } catch {
    return false;
  }
}

/** Lê e REMOVE o arquivo guardado (consome uma vez só). */
export function pegarEntrada(): ArquivoEntrada | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (!bruto) return null;
    sessionStorage.removeItem(CHAVE);
    const reg = JSON.parse(bruto) as ArquivoEntrada;
    if (!reg?.base64) return null;
    return reg;
  } catch {
    return null;
  }
}

/** Reconstrói um File a partir do registro guardado. */
export function entradaParaFile(reg: ArquivoEntrada): File {
  const bin = atob(reg.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], reg.nome, { type: reg.mime });
}

/**
 * Gera um nome de arquivo seguro para usar como CHAVE no Supabase Storage.
 *
 * O Storage recusa chaves com caracteres não-ASCII (acentos, "ç", travessão "—", etc.) e devolve
 * "Invalid key" no upload. Além do NFC (que recompõe acento decomposto do Finder do macOS), aqui
 * removemos os diacríticos e trocamos qualquer caractere fora de [A-Za-z0-9._-] por "-", preservando
 * a extensão. O prefixo de timestamp em quem chama garante a unicidade, então colisão de nome não é
 * problema.
 */
export function nomeArquivoSeguro(nome: string): string {
  const limpar = (s: string) =>
    s
      .normalize("NFKD") // separa os acentos das letras base
      .replace(/[̀-ͯ]/g, "") // remove os diacríticos
      .replace(/[^A-Za-z0-9._-]+/g, "-") // tudo que não é seguro vira hífen
      .replace(/-{2,}/g, "-") // colapsa hífens repetidos
      .replace(/^[-.]+|[-.]+$/g, ""); // tira hífen/ponto das pontas

  const nfc = (nome || "").normalize("NFC");
  const ponto = nfc.lastIndexOf(".");
  const base = ponto > 0 ? nfc.slice(0, ponto) : nfc;
  const ext = ponto > 0 ? nfc.slice(ponto + 1) : "";

  const b = limpar(base) || "arquivo";
  const e = limpar(ext).toLowerCase();
  return e ? `${b}.${e}` : b;
}

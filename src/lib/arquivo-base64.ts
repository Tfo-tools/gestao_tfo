// Lê um File (no navegador) como base64 sem o prefixo "data:...;base64,".
// Usado para subir anexos PELO SERVIDOR do app (mesma origem) quando o upload
// direto no Storage é bloqueado por rede/antivírus/extensão.
export function fileParaBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result);
      resolve(s.slice(s.indexOf(",") + 1));
    };
    r.onerror = () => reject(new Error("não consegui ler o arquivo"));
    r.readAsDataURL(file);
  });
}

// Arquivos até este tamanho sobem pelo servidor (base64 ~+33% precisa caber no
// limite de corpo da Vercel, ~4,5 MB). Acima disso, usa upload direto (URL assinada).
export const LIMITE_UPLOAD_SERVIDOR = 3 * 1024 * 1024;

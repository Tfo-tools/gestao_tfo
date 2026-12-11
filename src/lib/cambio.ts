/**
 * Câmbio das compras em dólar e projeções do Focus — dados públicos do Banco Central (Olinda).
 * Sem chave de API: são serviços abertos do BC.
 */

const OLINDA = "https://olinda.bcb.gov.br/olinda/servico";

/** IOF das compras internacionais no cartão (Decreto 12.499/2025). */
export const IOF_CARTAO_INTERNACIONAL = 0.035;

function mmddyyyy(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${m}-${d}-${a}`;
}

function diaAnterior(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

/** PTAX de venda do dia (ou do último dia útil antes dele, até 7 dias para trás). */
export async function buscarPtax(dataIso: string): Promise<{ data: string; venda: number } | null> {
  let dia = dataIso.slice(0, 10);
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    const url = `${OLINDA}/PTAX/versao/v1/odata/CotacaoDolarDia(dataCotacao=@dataCotacao)?@dataCotacao='${mmddyyyy(dia)}'&$format=json`;
    try {
      const r = await fetch(url, { cache: "force-cache" });
      if (r.ok) {
        const j = (await r.json()) as { value?: { cotacaoVenda: number }[] };
        const v = j.value?.[0]?.cotacaoVenda;
        if (v) return { data: dia, venda: v };
      }
    } catch {
      return null;
    }
    dia = diaAnterior(dia);
  }
  return null;
}

/** Spread do cartão numa compra em dólar. Sem IOF informado, considera os 3,5% dentro do valor cobrado. */
export function calcularSpread(valorCobradoBrl: number, valorUsd: number, ptax: number, iofBrl: number | null): number | null {
  if (!(valorCobradoBrl > 0) || !(valorUsd > 0) || !(ptax > 0)) return null;
  const semIof = iofBrl != null ? valorCobradoBrl - iofBrl : valorCobradoBrl / (1 + IOF_CARTAO_INTERNACIONAL);
  return Math.round((semIof / (valorUsd * ptax) - 1) * 100000) / 100000;
}

/** Medianas mais recentes do Focus (IPCA anual e câmbio de fim de ano) para os próximos anos. */
export async function buscarFocus(): Promise<
  { data_referencia: string; ipca: Record<string, number>; cambio: Record<string, number> } | { erro: string }
> {
  type Linha = { Indicador: string; Data: string; DataReferencia: string; Mediana: number; baseCalculo: number };
  const pegar = async (indicador: string): Promise<Linha[]> => {
    const filtro = encodeURIComponent(`Indicador eq '${indicador}' and baseCalculo eq 0`);
    const url = `${OLINDA}/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$top=40&$filter=${filtro}&$orderby=Data%20desc&$format=json&$select=Indicador,Data,DataReferencia,Mediana,baseCalculo`;
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`Banco Central respondeu ${r.status}`);
    const j = (await r.json()) as { value?: Linha[] };
    return j.value ?? [];
  };
  try {
    const [ipca, cambio] = await Promise.all([pegar("IPCA"), pegar("Câmbio")]);
    const data = ipca[0]?.Data;
    if (!data) return { erro: "O Banco Central não devolveu dados do Focus." };
    const daData = (xs: Linha[]) => {
      const d = xs[0]?.Data;
      const out: Record<string, number> = {};
      for (const x of xs) if (x.Data === d) out[x.DataReferencia] = x.Mediana;
      return out;
    };
    const ipcaAno = Object.fromEntries(Object.entries(daData(ipca)).map(([a, v]) => [a, Math.round((v / 100) * 100000) / 100000]));
    return { data_referencia: data, ipca: ipcaAno, cambio: daData(cambio) };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não consegui falar com o Banco Central." };
  }
}

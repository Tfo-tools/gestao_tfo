import {
  CONVERSAO_WOW,
  normalizarPremissas,
  type ConversaoMutuo,
  type Premissas,
  type ProgramaCenario,
  type TipoPrograma,
} from "@/lib/plano-mestre";
import { INVESTIMENTO_PADRAO, type InvestimentoPlano } from "@/lib/logica-planejamento";

/** Regras de um programa de captação (edital, aceleradora, investidor), cadastradas em Captações.
 * Servem para gerar o plano do programa a partir do plano base: o programa muda a velocidade de
 * crescimento e quem paga o custo, não a existência do custo (princípio das sócias, 09/12/2026). */
export type RegrasPrograma = {
  instrumento: TipoPrograma;
  valor_min: number | null;
  valor_max: number | null;
  /** Valor que a TFO pretende captar: é o que entra no plano. */
  valor_planejado: number | null;
  /** Desembolso: nº de parcelas mensais e mês da 1ª ("AAAA-MM"; vazio = início do plano). */
  desembolso: { parcelas: number; inicio: string | null };
  conversao: ConversaoMutuo | null; // mútuo conversível
  valuation_pre: number | null; // equity
  contrapartida_pct: number | null; // fomento: parte paga pela TFO
  /** Horizonte que o programa pede para o plano (ex.: 36 meses); vazio = o do plano base. */
  horizonte_meses: number | null;
  /** Com o programa, entram as linhas de evolução (contratações e investimentos para crescer). */
  incluir_evolucao: boolean;
  /** Crescimento ao mês por fase de maturidade com o programa, na ordem das fases; null = não muda. */
  crescimento_fases: (number | null)[] | null;
  /** De onde vem o crescimento: "investimento" = a venda a mais nasce do dinheiro gasto em mídia;
   * "digitado" = usa o % por fase acima e as linhas de evolução (como o plano enviado à WOW). */
  modo_crescimento: "investimento" | "digitado";
  /** Como o investimento é dividido e quanto ele vende; null = padrão do instrumento. */
  investimento: Omit<InvestimentoPlano, "programa_id" | "subvencao"> | null;
  link: string;
  etapas: string; // etapas, datas e o que cada uma exige
  usos_permitidos: string; // em que o dinheiro pode ser usado
  posicionamento: string; // como se posicionar (para o agente de captação)
};

export const REGRAS_VAZIAS: RegrasPrograma = {
  instrumento: "subvencao",
  valor_min: null,
  valor_max: null,
  valor_planejado: null,
  desembolso: { parcelas: 1, inicio: null },
  conversao: null,
  valuation_pre: null,
  contrapartida_pct: null,
  horizonte_meses: null,
  incluir_evolucao: false,
  crescimento_fases: null,
  modo_crescimento: "investimento",
  investimento: null,
  link: "",
  etapas: "",
  usos_permitidos: "",
  posicionamento: "",
};

/** Divisão padrão por instrumento. Fomento não reembolsável paga desenvolvimento, não mídia; numa
 * rodada de participação o dinheiro entra de uma vez e é gasto em 18 meses. Hipóteses da TFO. */
export function investimentoPadrao(instrumento: TipoPrograma): Omit<InvestimentoPlano, "programa_id" | "subvencao"> {
  const { comercial_pct, produto_pct, meses, atraso_meses, custo_por_venda, ciclo_meses, reinvestimento_pct } = INVESTIMENTO_PADRAO;
  const base = { comercial_pct, produto_pct, meses, atraso_meses, custo_por_venda, ciclo_meses, reinvestimento_pct };
  if (instrumento === "subvencao") return { ...base, comercial_pct: 0, produto_pct: 1 };
  if (instrumento === "equity") return { ...base, meses: 18 };
  return base;
}

export function normalizarRegras(r: Partial<RegrasPrograma> | null | undefined, tipoPrograma?: string): RegrasPrograma {
  const base = structuredClone(REGRAS_VAZIAS);
  if (tipoPrograma === "mutuo") base.instrumento = "mutuo_conversivel";
  else if (tipoPrograma === "investimento") base.instrumento = "equity";
  else if (tipoPrograma === "emprestimo") base.instrumento = "outro";
  if (!r || Object.keys(r).length === 0) return base;
  return {
    ...base,
    ...r,
    desembolso: { ...base.desembolso, ...(r.desembolso ?? {}) },
    conversao: r.conversao ? { ...CONVERSAO_WOW, ...r.conversao } : null,
    // Programa que já tinha o crescimento digitado continua nele até alguém trocar.
    modo_crescimento: r.modo_crescimento ?? (r.crescimento_fases?.some((x) => x != null) ? "digitado" : "investimento"),
  };
}

function somaMes(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** O que falta nas regras para gerar o plano do programa (vazio = pode gerar). */
export function faltasParaGerar(r: RegrasPrograma): string[] {
  const f: string[] = [];
  if (!r.valor_planejado || r.valor_planejado <= 0) f.push("o valor que a TFO pretende captar");
  if (r.instrumento === "mutuo_conversivel" && !r.conversao) f.push("as regras de conversão do mútuo");
  if (r.instrumento === "equity" && !r.valuation_pre) f.push("o valuation pré-money");
  return f;
}

/** Premissas do plano do programa: cópia do plano base com o programa incluído (parcelas no caixa e,
 * no mútuo, a conversão), o horizonte pedido e o crescimento: o que o investimento compra em vendas ou,
 * no modo digitado, o % por fase com as linhas de evolução. */
export function premissasDoPrograma(
  base: Partial<Premissas>,
  programa: { id: string; nome: string },
  regras: RegrasPrograma,
): Premissas {
  const p = normalizarPremissas(structuredClone(base));
  const valor = regras.valor_planejado ?? 0;
  const n = Math.max(1, Math.round(regras.desembolso.parcelas || 1));
  const inicio = regras.desembolso.inicio || p.inicio;
  const cada = Math.round((valor / n) * 100) / 100;
  const parcelas = Array.from({ length: n }, (_, i) => ({
    mes: somaMes(inicio, i),
    valor: i === n - 1 ? Math.round((valor - cada * (n - 1)) * 100) / 100 : cada,
  }));
  const prog: ProgramaCenario = {
    id: `cap-${programa.id}`,
    nome: programa.nome,
    tipo: regras.instrumento,
    programa_id: programa.id,
    parcelas,
    ...(regras.instrumento === "mutuo_conversivel" ? { conversao: { ...CONVERSAO_WOW, ...(regras.conversao ?? {}) } } : {}),
    ...(regras.instrumento === "equity" && regras.valuation_pre ? { valuation_pre: regras.valuation_pre } : {}),
  };
  p.programas = [...(p.programas ?? []).filter((x) => x.programa_id !== programa.id), prog];
  // Reserva de caixa só a partir da 1ª parcela do programa (decisão das sócias, 12/12/2026).
  if (valor > 0) p.reserva_caixa_inicio = inicio;
  if (regras.horizonte_meses && regras.horizonte_meses > 0) p.horizonte_meses = Math.round(regras.horizonte_meses);
  if (regras.modo_crescimento === "investimento") {
    // A venda a mais nasce do gasto; as linhas de evolução e o crescimento digitado não entram.
    p.incluir_evolucao = false;
    p.investimento = {
      ...investimentoPadrao(regras.instrumento),
      ...(regras.investimento ?? {}),
      programa_id: programa.id,
      subvencao: regras.instrumento === "subvencao",
    };
    return p;
  }
  p.investimento = null;
  if (regras.incluir_evolucao) p.incluir_evolucao = true;
  if (regras.crescimento_fases?.some((x) => x != null)) {
    p.maturidade.ativo = true;
    p.maturidade.fases = p.maturidade.fases.map((f, i) => ({
      ...f,
      crescimento_mes: regras.crescimento_fases?.[i] ?? f.crescimento_mes,
    }));
  }
  return p;
}

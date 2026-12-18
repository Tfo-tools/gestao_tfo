import type { Premissa } from "./valuation";
import { premissaValor } from "./valuation";

/**
 * Núcleo matemático dos métodos de valuation (funções puras).
 *
 * Berkus já vive em valuation-berkus.ts e é reusado. Aqui ficam Scorecard (Bill Payne), Risk Factor
 * Summation (RFS) e Venture Capital Method (VCM). Os pesos/ajustes/múltiplos vêm do cadastro de
 * premissas (editável, com fonte). Número da TFO (ARR) entra como argumento — vem do plano, nunca daqui.
 */

// ── Scorecard (Bill Payne) ──────────────────────────────────────────────────────────────────────
export const FATORES_SCORECARD = [
  { chave: "equipe", label: "Força da equipe de gestão" },
  { chave: "tam", label: "Tamanho da oportunidade (TAM)" },
  { chave: "produto", label: "Produto e tecnologia" },
  { chave: "competitivo", label: "Ambiente competitivo" },
  { chave: "marketing_vendas", label: "Marketing, vendas e parcerias" },
  { chave: "aportes", label: "Necessidade de aportes adicionais" },
  { chave: "outros", label: "Outros fatores (regulatório, reputação)" },
] as const;

export type FatorScorecard = (typeof FATORES_SCORECARD)[number]["chave"];

/** scores: 1,0 = 100% da média dos concorrentes (acima = melhor; abaixo = pior). */
export type ScorecardEntradas = { mediana: number; scores: Record<string, number> };

export type DetalheScorecard = { chave: string; label: string; peso: number; score: number; contribuicao: number };

export function calcularScorecard(
  entradas: ScorecardEntradas,
  premissas: Premissa[],
): { valor: number; multiplicador: number; detalhe: DetalheScorecard[] } {
  let multiplicador = 0;
  const detalhe: DetalheScorecard[] = FATORES_SCORECARD.map((f) => {
    const peso = premissaValor(premissas, "escala_scorecard", f.chave) ?? 0;
    const score = entradas.scores[f.chave] ?? 1;
    const contribuicao = peso * score;
    multiplicador += contribuicao;
    return { chave: f.chave, label: f.label, peso, score, contribuicao };
  });
  return { valor: entradas.mediana * multiplicador, multiplicador, detalhe };
}

// ── Risk Factor Summation (RFS) ─────────────────────────────────────────────────────────────────
export const NIVEIS_RFS = [
  { chave: "muito_favoravel", label: "Muito favorável", risco: "risco muito baixo" },
  { chave: "favoravel", label: "Favorável", risco: "risco baixo" },
  { chave: "neutro", label: "Neutro", risco: "risco médio" },
  { chave: "desfavoravel", label: "Desfavorável", risco: "risco alto" },
  { chave: "muito_desfavoravel", label: "Muito desfavorável", risco: "risco muito alto" },
] as const;

export type NivelRfs = (typeof NIVEIS_RFS)[number]["chave"];

/** As 12 categorias de risco do RFS (Ohio TechAngels). */
export const RISCOS_RFS = [
  { chave: "gestao", label: "Risco de gestão" },
  { chave: "estagio", label: "Estágio do negócio" },
  { chave: "legislativo", label: "Risco legislativo/político" },
  { chave: "manufatura", label: "Risco de manufatura/operações" },
  { chave: "vendas_marketing", label: "Risco de vendas e marketing" },
  { chave: "captacao", label: "Risco de captação de recursos" },
  { chave: "concorrencia", label: "Risco de concorrência" },
  { chave: "tecnologico", label: "Risco tecnológico" },
  { chave: "litigios", label: "Risco de litígios" },
  { chave: "internacional", label: "Risco internacional" },
  { chave: "reputacao", label: "Risco de reputação" },
  { chave: "exit", label: "Potencial de saída lucrativa (exit)" },
] as const;

export type RiscoRfs = (typeof RISCOS_RFS)[number]["chave"];

export type RfsEntradas = { base: number; niveis: Record<string, NivelRfs> };

export type DetalheRfs = { chave: string; label: string; nivel: NivelRfs; ajuste: number };

export function calcularRfs(
  entradas: RfsEntradas,
  premissas: Premissa[],
): { valor: number; ajusteTotal: number; detalhe: DetalheRfs[] } {
  let ajusteTotal = 0;
  const detalhe: DetalheRfs[] = RISCOS_RFS.map((r) => {
    const nivel = entradas.niveis[r.chave] ?? "neutro";
    const ajuste = premissaValor(premissas, "escala_rfs", nivel) ?? 0;
    ajusteTotal += ajuste;
    return { chave: r.chave, label: r.label, nivel, ajuste };
  });
  return { valor: entradas.base + ajusteTotal, ajusteTotal, detalhe };
}

// ── Venture Capital Method (VCM) — valor presente (padrão) e valor de saída no horizonte ──────────
export type VcmEntradas = {
  /** ARR projetado no ano-alvo (vem do plano). */
  arrHorizonte: number;
  /** Múltiplos EV/Receita (faixa). */
  multMin: number;
  multMax: number;
  /** Horizonte em anos (T): ex. 3 ou 5. */
  anos: number;
  /** Taxa de retorno-alvo do investidor (r a.a., fração). */
  taxaRetorno: number;
  /** Aporte da rodada (I). Nulo = não informado; aí o pré-money presente não é calculado. */
  aporte: number | null;
};

export type VcmResultado = {
  /** Valor de saída no ano T (o que alguns investidores pedem). */
  saidaMin: number;
  saidaMax: number;
  /** Valor presente do post-money (valor de saída descontado pela taxa de retorno). */
  presentePostMin: number;
  presentePostMax: number;
  /** Pré-money presente (padrão da maioria) = PV do post-money − aporte. Nulo se aporte não informado. */
  presentePreMin: number | null;
  presentePreMax: number | null;
  fatorDesconto: number;
};

export function calcularVcm(e: VcmEntradas): VcmResultado {
  const fatorDesconto = Math.pow(1 + e.taxaRetorno, e.anos);
  const saidaMin = e.arrHorizonte * e.multMin;
  const saidaMax = e.arrHorizonte * e.multMax;
  const presentePostMin = saidaMin / fatorDesconto;
  const presentePostMax = saidaMax / fatorDesconto;
  return {
    saidaMin,
    saidaMax,
    presentePostMin,
    presentePostMax,
    presentePreMin: e.aporte != null ? presentePostMin - e.aporte : null,
    presentePreMax: e.aporte != null ? presentePostMax - e.aporte : null,
    fatorDesconto,
  };
}

// ── Regra da Diluição — aporte ÷ participação = post-money ────────────────────────────────────────
export type DiluicaoEntradas = {
  /** Aporte da rodada (R$). */
  aporte: number;
  /** Participação que o investidor recebe (fração: 0,10 = 10%). */
  participacao: number;
};
export type DiluicaoResultado = { postMoney: number | null; preMoney: number | null };

/** post = aporte ÷ participação; pré = post − aporte. O que entra na faixa é o pré-money. */
export function calcularDiluicao(e: DiluicaoEntradas): DiluicaoResultado {
  if (!(e.participacao > 0) || !(e.aporte > 0)) return { postMoney: null, preMoney: null };
  const postMoney = e.aporte / e.participacao;
  return { postMoney, preMoney: postMoney - e.aporte };
}

// ── Mútuo Conversível — teto (cap) e desconto na conversão ────────────────────────────────────────
export type MutuoEntradas = {
  /** Valuation Cap: teto do valuation na conversão (R$). */
  cap: number;
  /** Desconto na conversão (fração: 0,20 = 20%). */
  desconto: number;
  /** Pré-money estimado da próxima rodada (R$). Nulo = usa só o cap como referência. */
  proximaPreMoney: number | null;
};
export type MutuoResultado = {
  /** Valuation de referência da conversão (pré-money) = menor entre cap e (próxima × (1 − desconto)). */
  valorConversao: number | null;
  /** Valuation que o desconto implicaria, se a próxima rodada foi informada. */
  valorPorDesconto: number | null;
};

export function calcularMutuo(e: MutuoEntradas): MutuoResultado {
  const cap = e.cap > 0 ? e.cap : null;
  const valorPorDesconto =
    e.proximaPreMoney != null && e.proximaPreMoney > 0 ? e.proximaPreMoney * (1 - e.desconto) : null;
  let valorConversao: number | null = null;
  if (cap != null && valorPorDesconto != null) valorConversao = Math.min(cap, valorPorDesconto);
  else valorConversao = cap ?? valorPorDesconto;
  return { valorConversao, valorPorDesconto };
}

// ── Múltiplos de Receita (ARR/MRR) — ARR do plano × múltiplo do setor ─────────────────────────────
export type MultiploReceitaEntradas = {
  /** ARR usado (R$) — vem do plano, nunca estimado aqui. */
  arr: number;
  multMin: number;
  multMax: number;
};
export type MultiploReceitaResultado = { min: number; max: number; medio: number } | null;

export function calcularMultiploReceita(e: MultiploReceitaEntradas): MultiploReceitaResultado {
  if (!(e.arr > 0)) return null;
  const min = e.arr * e.multMin;
  const max = e.arr * e.multMax;
  return { min, max, medio: (min + max) / 2 };
}

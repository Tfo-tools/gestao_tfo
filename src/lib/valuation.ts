import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Valuation de EMPRESA — base do modelo (fase 1).
 *
 * Uma rodada de valuation (valuation_rodadas) tem um estágio e vários métodos (valuation_metodos); o
 * resultado consolidado é a faixa de triangulação (Football Field). As premissas de mercado
 * (valuation_premissas) são editáveis, com fonte e data — número da TFO (ARR, receita) NUNCA sai daqui,
 * vem do plano. Os métodos recomendados por estágio seguem o cap. 4 do guia (Berkus/Scorecard/RFS no
 * pré-receita; VCM/First Chicago no early; DCF/Opções Reais/Monte Carlo no growth).
 */

export type EstagioValuation = "pre_seed" | "seed" | "early" | "growth";

export type MetodoValuation =
  | "berkus"
  | "scorecard"
  | "rfs"
  | "cost_duplicate"
  | "reputacao"
  | "vcm"
  | "first_chicago"
  | "dcf"
  | "real_options"
  | "monte_carlo";

export const ESTAGIOS: { valor: EstagioValuation; rotulo: string; descricao: string }[] = [
  { valor: "pre_seed", rotulo: "Pre-Seed", descricao: "Pré-receita, sem produto vendendo de forma recorrente." },
  { valor: "seed", rotulo: "Seed", descricao: "MVP no mercado, validando Product-Market Fit." },
  { valor: "early", rotulo: "Early-Stage (Séries A/B)", descricao: "Tração e escala, ARR recorrente." },
  { valor: "growth", rotulo: "Growth / Pré-IPO", descricao: "Consolidada, FCFF positivo, múltiplos públicos." },
];

export const ROTULO_ESTAGIO: Record<EstagioValuation, string> = Object.fromEntries(
  ESTAGIOS.map((e) => [e.valor, e.rotulo]),
) as Record<EstagioValuation, string>;

export type GrupoMetodo = "qualitativo" | "quantitativo" | "estocastico";
export type PapelMetodo = "principal" | "complementar";

export const METODOS: Record<MetodoValuation, { rotulo: string; grupo: GrupoMetodo; fonte: string }> = {
  berkus: { rotulo: "Método Berkus", grupo: "qualitativo", fonte: "Berkus (2016)" },
  scorecard: { rotulo: "Scorecard (Bill Payne)", grupo: "qualitativo", fonte: "Payne (2011) / ACA" },
  rfs: { rotulo: "Risk Factor Summation", grupo: "qualitativo", fonte: "Ohio TechAngels / Payne (2011)" },
  cost_duplicate: { rotulo: "Cost-to-Duplicate (piso)", grupo: "qualitativo", fonte: "Yousefi (2024); Montani et al. (2020)" },
  reputacao: { rotulo: "Fator Reputação", grupo: "qualitativo", fonte: "ResearchGate (2024)" },
  vcm: { rotulo: "Venture Capital Method", grupo: "quantitativo", fonte: "Sahlman / HBS (1987)" },
  first_chicago: { rotulo: "First Chicago (cenários)", grupo: "quantitativo", fonte: "Göbel (2016)" },
  dcf: { rotulo: "DCF ajustado (Damodaran)", grupo: "quantitativo", fonte: "Damodaran (2009/2014)" },
  real_options: { rotulo: "Opções Reais (Black-Scholes)", grupo: "quantitativo", fonte: "Göbel (2016); Vernimmen" },
  monte_carlo: { rotulo: "Simulação de Monte Carlo", grupo: "estocastico", fonte: "Yousefi (2024); SINAPE (2026)" },
};

/** Métodos recomendados por estágio (guia, cap. 4), com o papel de cada um na triangulação. */
export const METODOS_POR_ESTAGIO: Record<EstagioValuation, { metodo: MetodoValuation; papel: PapelMetodo }[]> = {
  pre_seed: [
    { metodo: "berkus", papel: "principal" },
    { metodo: "scorecard", papel: "principal" },
    { metodo: "rfs", papel: "complementar" },
    { metodo: "cost_duplicate", papel: "complementar" },
    { metodo: "reputacao", papel: "complementar" },
  ],
  seed: [
    { metodo: "scorecard", papel: "principal" },
    { metodo: "rfs", papel: "principal" },
    { metodo: "vcm", papel: "complementar" },
    { metodo: "reputacao", papel: "complementar" },
  ],
  early: [
    { metodo: "vcm", papel: "principal" },
    { metodo: "first_chicago", papel: "principal" },
    { metodo: "dcf", papel: "complementar" },
    { metodo: "monte_carlo", papel: "complementar" },
  ],
  growth: [
    { metodo: "dcf", papel: "principal" },
    { metodo: "vcm", papel: "principal" },
    { metodo: "real_options", papel: "complementar" },
    { metodo: "monte_carlo", papel: "complementar" },
  ],
};

// ── Premissas (cadastro de benchmarks, editável) ────────────────────────────────────────────────
export type UnidadePremissa = "brl" | "pct" | "mult" | "num";

export type Premissa = {
  id: string;
  grupo: string;
  estagio: string;
  chave: string;
  valor: number;
  unidade: UnidadePremissa;
  fonte: string | null;
  fonte_data: string | null;
  observacoes: string | null;
  ativo: boolean;
  validado: boolean;
};

// ── Linhas do banco ─────────────────────────────────────────────────────────────────────────────
export type RodadaValuation = {
  id: string;
  titulo: string;
  estagio: EstagioValuation;
  data_referencia: string;
  cenario_id: string | null;
  faixa_min: number | null;
  faixa_max: number | null;
  valor_sintetico: number | null;
  status: "rascunho" | "final";
  observacoes: string | null;
};

export type ResultadoMetodo = {
  id: string;
  rodada_id: string;
  metodo: MetodoValuation;
  entradas: Record<string, unknown>;
  valor: number | null;
  peso: number;
  incluir: boolean;
  observacoes: string | null;
};

/** Carrega as premissas ativas (todas, ou de um grupo). Mesmo padrão de carregarTaxasVigentes. */
export async function carregarPremissas(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  grupo?: string,
): Promise<Premissa[]> {
  let q = supabase.from("valuation_premissas").select("*").eq("ativo", true);
  if (grupo) q = q.eq("grupo", grupo);
  const { data } = await q;
  return ((data ?? []) as Premissa[]).map((p) => ({ ...p, valor: Number(p.valor) }));
}

/** Valor de uma premissa por grupo/chave; usa a do estágio pedido e cai para 'todos' se não houver. */
export function premissaValor(
  premissas: Premissa[],
  grupo: string,
  chave: string,
  estagio?: EstagioValuation,
): number | null {
  const candidatos = premissas.filter((p) => p.grupo === grupo && p.chave === chave);
  const especifica = estagio ? candidatos.find((p) => p.estagio === estagio) : undefined;
  const geral = candidatos.find((p) => p.estagio === "todos");
  const escolhida = especifica ?? geral ?? candidatos[0];
  return escolhida ? escolhida.valor : null;
}

// ── Football Field: triangulação dos métodos incluídos ──────────────────────────────────────────
export type FootballField = { min: number; max: number; sintetico: number; n: number } | null;

/**
 * A faixa consolidada: menor e maior pré-money entre os métodos incluídos, e o valor sintético =
 * média ponderada pelos pesos (é a "VALUATION SINTÉTICO" da matriz de triangulação do guia, cap. 5).
 */
export function footballField(metodos: { valor: number | null; peso: number; incluir: boolean }[]): FootballField {
  const validos = metodos.filter(
    (m): m is { valor: number; peso: number; incluir: boolean } =>
      m.incluir && m.valor != null && Number.isFinite(m.valor) && m.peso > 0,
  );
  if (validos.length === 0) return null;
  const valores = validos.map((m) => m.valor);
  const somaPeso = validos.reduce((s, m) => s + m.peso, 0);
  const sintetico = validos.reduce((s, m) => s + m.valor * m.peso, 0) / somaPeso;
  return { min: Math.min(...valores), max: Math.max(...valores), sintetico, n: validos.length };
}

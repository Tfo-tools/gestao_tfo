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
  | "diluicao"
  | "mutuo_conversivel"
  | "multiplo_receita"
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
  vcm: { rotulo: "Método do Venture Capital (VC)", grupo: "quantitativo", fonte: "Sahlman / HBS (1987)" },
  diluicao: { rotulo: "Regra da Diluição", grupo: "quantitativo", fonte: "Prática de mercado VC/anjo BR" },
  mutuo_conversivel: { rotulo: "Mútuo Conversível", grupo: "quantitativo", fonte: "Prática de mercado VC/anjo BR" },
  multiplo_receita: { rotulo: "Múltiplos de Receita (ARR/MRR)", grupo: "quantitativo", fonte: "Prática de mercado SaaS BR" },
  first_chicago: { rotulo: "First Chicago (cenários)", grupo: "quantitativo", fonte: "Göbel (2016)" },
  dcf: { rotulo: "DCF ajustado (Damodaran)", grupo: "quantitativo", fonte: "Damodaran (2009/2014)" },
  real_options: { rotulo: "Opções Reais (Black-Scholes)", grupo: "quantitativo", fonte: "Göbel (2016); Vernimmen" },
  monte_carlo: { rotulo: "Simulação de Monte Carlo", grupo: "estocastico", fonte: "Yousefi (2024); SINAPE (2026)" },
};

/**
 * Explicação em português de cada método, para a tela guiar a escolha. Descrição, fase, perfil de
 * investidor e maturidade vêm da literatura (fonte em METODOS). O campo `usoBrasil` é uma orientação
 * geral de prática de mercado — não um dado fechado do mercado BR; por isso a tela o marca como tal.
 */
export type UsoBrasil = "amplo" | "moderado" | "pouco";
export type MetodoInfo = {
  descricao: string;
  fase: string;
  perfilInvestidor: string;
  usoBrasil: UsoBrasil;
  usoBrasilNota: string;
  maturidade: string;
};

export const METODO_INFO: Record<MetodoValuation, MetodoInfo> = {
  berkus: {
    descricao:
      "Dá valor a cinco pilares qualitativos (ideia, protótipo, equipe, parcerias e mercado), cada um com um teto em reais. A soma é o pré-money. Serve quando ainda não há receita para projetar.",
    fase: "Pré-seed (pré-receita)",
    perfilInvestidor: "Investidor-anjo e aceleradoras",
    usoBrasil: "pouco",
    usoBrasilNota: "Conhecido, mas raramente apresentado como peça de valuation por aqui.",
    maturidade: "Startups no início, sem produto vendendo",
  },
  scorecard: {
    descricao:
      "Parte da mediana de valuation de startups parecidas na mesma fase e ajusta para cima ou para baixo por 7 fatores (equipe, mercado, produto, concorrência…).",
    fase: "Pré-seed e seed",
    perfilInvestidor: "Grupos de investidor-anjo",
    usoBrasil: "moderado",
    usoBrasilNota: "Usado por grupos de anjo; depende de haver uma mediana de mercado local confiável.",
    maturidade: "Startups no início",
  },
  rfs: {
    descricao:
      "Parte de uma base (a mediana) e soma ou subtrai conforme 12 tipos de risco (gestão, tecnologia, regulatório, concorrência…).",
    fase: "Pré-seed e seed",
    perfilInvestidor: "Investidor-anjo",
    usoBrasil: "pouco",
    usoBrasilNota: "Complementar; raramente apresentado sozinho.",
    maturidade: "Startups no início",
  },
  cost_duplicate: {
    descricao:
      "Estima quanto custaria recriar a empresa do zero (desenvolvimento, ativos). Serve como piso do valuation, não como teto.",
    fase: "Pré-seed",
    perfilInvestidor: "Referência de piso para investidor conservador",
    usoBrasil: "pouco",
    usoBrasilNota: "Pouco usado como valuation principal; útil como piso de negociação.",
    maturidade: "Startups no início",
  },
  reputacao: {
    descricao: "Ajusta o valuation pelo histórico e reputação dos fundadores (trajetória, saídas anteriores).",
    fase: "Pré-seed",
    perfilInvestidor: "Investidor-anjo",
    usoBrasil: "pouco",
    usoBrasilNota: "Não é método consagrado; entra como complemento.",
    maturidade: "Startups no início",
  },
  vcm: {
    descricao:
      "Projeta o valor de venda da empresa no ano em que o investidor quer sair (receita futura × múltiplo) e traz para hoje descontando pela taxa de retorno que ele exige.",
    fase: "Seed a Série A/B (precisa de projeção de receita)",
    perfilInvestidor: "Fundos de venture capital",
    usoBrasil: "amplo",
    usoBrasilNota: "É o raciocínio padrão dos fundos de VC.",
    maturidade: "Startups com projeção de tração",
  },
  diluicao: {
    descricao:
      "O caminho mais direto: você diz quanto o investidor aporta e que fatia (%) ele recebe. O valuation pós-aporte sai da conta (aporte ÷ fatia) e o pré-money é o pós menos o aporte. É como a maioria das rodadas iniciais fecha na prática.",
    fase: "Pré-seed e seed",
    perfilInvestidor: "Investidor-anjo e fundos seed",
    usoBrasil: "amplo",
    usoBrasilNota: "É o padrão de fechamento de rodada inicial no Brasil.",
    maturidade: "Startups no início, negociando a primeira rodada",
  },
  mutuo_conversivel: {
    descricao:
      "Comum para evitar discussão longa de valuation no começo: o investidor empresta agora e a dívida vira participação na próxima rodada, usando um teto (cap) e um desconto. O valor de referência é o teto, ou a conversão pelo desconto se a próxima rodada for menor que o teto.",
    fase: "Pré-seed e seed",
    perfilInvestidor: "Investidor-anjo e fundos seed",
    usoBrasil: "amplo",
    usoBrasilNota: "Muito usado no início para adiar a definição do valuation.",
    maturidade: "Startups no início, sem base para fechar valuation ainda",
  },
  multiplo_receita: {
    descricao:
      "Multiplica a receita recorrente anual (ARR, que vem do plano) por um fator do setor. É o método mais comum para startup de tecnologia/SaaS que já fatura de forma recorrente.",
    fase: "Seed a Série A em diante (precisa já ter receita recorrente)",
    perfilInvestidor: "Fundos de venture capital",
    usoBrasil: "amplo",
    usoBrasilNota: "Padrão para SaaS com tração; o múltiplo oscila com juros e crescimento.",
    maturidade: "Startups que já têm receita recorrente",
  },
  first_chicago: {
    descricao:
      "Monta três cenários (pessimista, base, otimista), calcula o valor em cada um e pondera pela probabilidade de cada acontecer.",
    fase: "Early-stage (Séries A/B)",
    perfilInvestidor: "Fundos de venture capital",
    usoBrasil: "moderado",
    usoBrasilNota: "Usado por fundos em rodadas com alguma tração.",
    maturidade: "Startups com tração",
  },
  dcf: {
    descricao:
      "Projeta o fluxo de caixa futuro da empresa e desconta para hoje. Precisa de histórico ou projeção financeira sólida.",
    fase: "Growth / empresas maduras",
    perfilInvestidor: "Private equity e VC late-stage",
    usoBrasil: "amplo",
    usoBrasilNota: "Padrão para empresas com resultado; frágil para startup sem caixa.",
    maturidade: "Empresas maduras, com caixa positivo",
  },
  real_options: {
    descricao:
      "Trata decisões estratégicas futuras como opções financeiras (Black-Scholes). Captura o valor da flexibilidade de esperar e decidir depois.",
    fase: "Growth",
    perfilInvestidor: "Investidor sofisticado / acadêmico",
    usoBrasil: "pouco",
    usoBrasilNota: "Raro na prática de mercado; mais acadêmico.",
    maturidade: "Empresas maduras ou projetos de grande incerteza",
  },
  monte_carlo: {
    descricao:
      "Roda milhares de cenários variando as premissas e devolve uma faixa de valuation (distribuição), não um número único.",
    fase: "Growth",
    perfilInvestidor: "Investidor sofisticado",
    usoBrasil: "pouco",
    usoBrasilNota: "Raro como peça de apresentação; usado em análise interna.",
    maturidade: "Empresas maduras ou com muitas incertezas",
  },
};

export const ROTULO_USO_BRASIL: Record<UsoBrasil, string> = {
  amplo: "Amplamente usado no Brasil",
  moderado: "Uso moderado no Brasil",
  pouco: "Pouco usado no Brasil",
};

/**
 * Métodos recomendados por estágio, no enquadramento que o mercado brasileiro de VC/anjo usa de fato
 * (estágio inicial: diluição, VC, mútuo, Berkus/Scorecard; tração: múltiplos de receita; avançado:
 * FCD). Os métodos internacionais pouco usados aqui (RFS, First Chicago, Opções Reais, Monte Carlo,
 * custo de duplicação, reputação) continuam existindo, mas saem da recomendação de estágio.
 */
export const METODOS_POR_ESTAGIO: Record<EstagioValuation, { metodo: MetodoValuation; papel: PapelMetodo }[]> = {
  pre_seed: [
    { metodo: "diluicao", papel: "principal" },
    { metodo: "vcm", papel: "principal" },
    { metodo: "mutuo_conversivel", papel: "complementar" },
    { metodo: "berkus", papel: "complementar" },
    { metodo: "scorecard", papel: "complementar" },
  ],
  seed: [
    { metodo: "vcm", papel: "principal" },
    { metodo: "diluicao", papel: "principal" },
    { metodo: "multiplo_receita", papel: "complementar" },
    { metodo: "mutuo_conversivel", papel: "complementar" },
    { metodo: "scorecard", papel: "complementar" },
  ],
  early: [
    { metodo: "multiplo_receita", papel: "principal" },
    { metodo: "vcm", papel: "principal" },
    { metodo: "dcf", papel: "complementar" },
  ],
  growth: [
    { metodo: "dcf", papel: "principal" },
    { metodo: "multiplo_receita", papel: "principal" },
    { metodo: "vcm", papel: "complementar" },
  ],
};

/** Texto de abertura de cada estágio — o enquadramento que aparece antes das caixinhas de método. */
export const INTRO_ESTAGIO: Record<EstagioValuation, string> = {
  pre_seed:
    "Quando a startup ainda não fatura (ou fatura pouquíssimo), o valuation não vem da contabilidade: ele se baseia no potencial, na equipe e na diluição societária. Abaixo, os modelos que fazem sentido para esta fase. Escolha um para simular.",
  seed:
    "Com o MVP no mercado e as primeiras receitas, o valuation ainda olha para potencial e equipe, mas já pode começar a usar a projeção de receita do plano. Abaixo, os modelos recomendados para esta fase. Escolha um para simular.",
  early:
    "Com produto validado e receita recorrente crescendo, o mercado passa a usar métricas objetivas — múltiplos sobre a receita recorrente (ARR) e projeção para o investidor. Abaixo, os modelos recomendados. Escolha um para simular.",
  growth:
    "Em estágio avançado, com operação grande e caixa mais previsível, entram os métodos das empresas maduras: Fluxo de Caixa Descontado e múltiplos. Abaixo, os modelos recomendados. Escolha um para simular.",
};

/**
 * Faixas de mercado para os rodapés dos campos — ajudam a sócia a se posicionar (que leitura está
 * passando ao investidor). São leitura geral de prática de mercado BR trazida pela sócia na conversa;
 * NÃO são número da TFO (ARR, receita, preço saem do plano/FATOS, nunca daqui).
 */
export const FAIXA_MERCADO: Record<string, string> = {
  diluicao_participacao: "Faixa usual numa rodada inicial: 10% a 20% de participação.",
  vcm_multiplo: "EV/Receita de saída costuma ficar entre 3× e 10× (3×–6× com juros altos).",
  vcm_retorno: "Fundos de seed costumam mirar retorno de 10× a 30× o capital no período (alto risco).",
  multiplo_receita: "SaaS de bom a alto desempenho: 3× a 10× o ARR (mais perto de 3×–6× com Selic alta).",
  // mutuo_* sem faixa: não há fonte nacional à altura para desconto/cap — [LACUNA].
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

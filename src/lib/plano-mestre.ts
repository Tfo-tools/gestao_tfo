/**
 * Plano mestre — motor de cálculo.
 *
 * Um plano só da empresa: as premissas de venda (testes, vendas por fase, mix de porte, preço,
 * renovação) geram os direcionadores de cada mês (clientes ativos, novos, horas de consultoria,
 * receita). Cada linha de custo tem uma regra (pm_regras) que diz como ela cresce a partir desses
 * direcionadores — o cálculo é refeito inteiro a cada mudança, nada fica gravado mês a mês.
 */
import {
  LOGICA_PADRAO,
  continuarDegraus,
  decidirPessoas,
  investimentoPadrao,
  normalizarLogica,
  papelDaRegra,
  pdDoMes,
  type DecisaoPessoas,
  type InvestimentoPlano,
  type LogicaPlanejamento,
} from "@/lib/logica-planejamento";
import {
  calcularImpostoSimples,
  calcularTributosPosSimples,
  LIMITE_SIMPLES_ANUAL,
  PARAMETROS_TRIBUTARIOS_PADRAO,
  type ParametrosTributarios,
} from "@/lib/impostos";

// ---------------------------------------------------------------------------------------------
// Tipos — regras de custo
// ---------------------------------------------------------------------------------------------

export type Direcionador =
  | "receita"
  | "receita_consultoria"
  | "receita_mensalidade"
  | "clientes_ativos"
  | "clientes_novos"
  | "clientes_implantacao"
  | "horas_consultoria"
  | "notas_fiscais"
  | "receita_12m"
  | "receita_media_ano_anterior"
  | "equipe_vendas"
  | "vendas_consultoria"
  | "vendas_diretas"
  | "receita_produto"
  | "receita_liquida"
  | "receita_mensalidade_ano1"
  | "receita_mensalidade_parceiros";

export const DIRECIONADORES: { value: Direcionador; label: string; unidade: "R$" | "un" | "h" }[] = [
  { value: "receita", label: "Receita total do mês", unidade: "R$" },
  { value: "receita_consultoria", label: "Receita de consultoria do mês", unidade: "R$" },
  { value: "receita_mensalidade", label: "Receita de mensalidades do mês", unidade: "R$" },
  { value: "clientes_ativos", label: "Clientes pagando mensalidade", unidade: "un" },
  { value: "clientes_novos", label: "Vendas novas no mês", unidade: "un" },
  { value: "clientes_implantacao", label: "Clientes em implantação (consultoria)", unidade: "un" },
  { value: "horas_consultoria", label: "Horas de consultoria entregues no mês", unidade: "h" },
  { value: "notas_fiscais", label: "Notas fiscais emitidas no mês", unidade: "un" },
  { value: "receita_12m", label: "Receita dos últimos 12 meses", unidade: "R$" },
  { value: "receita_media_ano_anterior", label: "Receita média mensal do ano anterior (revisão anual)", unidade: "R$" },
  { value: "equipe_vendas", label: "Pessoas em vendas (sócias + equipe contratada)", unidade: "un" },
  { value: "vendas_consultoria", label: "Vendas com consultoria no mês", unidade: "un" },
  { value: "vendas_diretas", label: "Vendas diretas de assinatura no mês", unidade: "un" },
  { value: "receita_produto", label: "Receita do produto (mensalidades + implementações)", unidade: "R$" },
  { value: "receita_liquida", label: "Receita líquida do mês (receita − impostos)", unidade: "R$" },
  { value: "receita_mensalidade_ano1", label: "Mensalidades do 1º ano de contrato (comissão de venda)", unidade: "R$" },
  { value: "receita_mensalidade_parceiros", label: "Mensalidades dos clientes dos consultores licenciados", unidade: "R$" },
];

export type Comportamento =
  | "fixo"
  | "escala"
  | "percentual"
  | "unitario"
  | "capacidade"
  | "cronograma"
  | "fator_r"
  | "piso_percentual"
  | "percentual_faixas"
  | "pessoas"
  | "anual_provisionado"
  | "manual"
  | "eventos";

export const COMPORTAMENTOS: { value: Comportamento; label: string; ajuda: string }[] = [
  { value: "fixo", label: "Fixo", ajuda: "Mesmo valor todo mês, com reajuste anual opcional." },
  {
    value: "escala",
    label: "Escala por degraus",
    ajuda:
      "Sobe em degraus conforme a receita ou o número de clientes. Você define as faixas de hoje e como os degraus seguem depois da última faixa (cada degrau pode ser mais largo que o anterior).",
  },
  { value: "percentual", label: "% de uma receita", ajuda: "Proporcional à receita (ex.: gateway, comissão, mídia)." },
  { value: "unitario", label: "Valor por unidade", ajuda: "Valor × direcionador (ex.: R$ por cliente ativo, R$ por hora de consultoria)." },
  {
    value: "capacidade",
    label: "Pessoas por produtividade",
    ajuda: "Quantas pessoas são necessárias para o volume (ex.: 1 vendedor a cada 4 vendas/mês) × custo por pessoa.",
  },
  { value: "cronograma", label: "Cronograma (mês a mês)", ajuda: "Valores pontuais em meses definidos (ex.: INPI, evento, lote de desenvolvimento)." },
  {
    value: "piso_percentual",
    label: "Fixo por degrau com alvo em % da receita",
    ajuda:
      "Valor fixo que sobe por degraus (ex.: pela receita dos 12 meses) e só passa a crescer quando o % da receita ultrapassa o fixo (ex.: marketing: R$ 5–8 mil fixos, alvo de 8%).",
  },
  {
    value: "percentual_faixas",
    label: "% da receita por faixa",
    ajuda: "Um percentual diferente da receita em cada faixa (ex.: orçamento de associações: 2%, depois 1%, depois 0,5%).",
  },
  {
    value: "pessoas",
    label: "Por pessoa",
    ajuda: "Uma linha com o valor de cada pessoa e a partir de quando muda (ex.: pró-labore de cada sócia).",
  },
  {
    value: "anual_provisionado",
    label: "Valor anual provisionado",
    ajuda: "Você informa quanto vai gastar em cada ano e o plano provisiona 1/12 por mês (ex.: feiras e eventos).",
  },
  { value: "manual", label: "Lançado mês a mês", ajuda: "Você lança o valor de cada mês que tiver gasto previsto." },
  {
    value: "eventos",
    label: "Feiras e eventos (tabela)",
    ajuda:
      "Uma linha por evento: inscrição, estande, patrocínio, material e a viagem. O total do ano é provisionado em 12 partes iguais. Passagem vai para 2.3.7; hospedagem e alimentação para 2.3.8.",
  },
  {
    value: "fator_r",
    label: "Pró-labore pelo Fator R",
    ajuda: "Pró-labore mínimo para a folha dos últimos 12 meses chegar ao alvo (28%) da receita — mantém a empresa no Anexo III do Simples.",
  },
];

export type Faixa = { ate: number; valor: number };
export type PessoaRegra = { nome: string; valores: { a_partir: string; valor: number }[]; ate?: string | null };
export type FaixaPct = { ate: number; pct: number };
export type Depois = { largura: number; incremento: number; fator: number };

export type ParametrosRegra = {
  valor?: number; // fixo, unitario
  base?: Direcionador; // escala, percentual, unitario, capacidade
  faixas?: Faixa[]; // escala
  depois?: Depois; // escala
  percentual?: number; // percentual (0.12 = 12%)
  capacidade?: number; // capacidade
  custo_por_pessoa?: number;
  minimo?: number;
  franquia?: number; // capacidade: volume que já é atendido sem contratar (ex.: vendas que as sócias fecham)
  custo_meia_pessoa?: number; // capacidade: custo quando a fração necessária é até meia pessoa (ex.: meio período)
  equipe?: "vendas"; // capacidade: as pessoas desta regra contam como equipe de vendas
  base_faixas?: Direcionador; // piso_percentual: direcionador das faixas do fixo
  faixas_pct?: FaixaPct[]; // percentual_faixas
  mes_inicio?: string; // cronograma "AAAA-MM-01"
  valores?: number[];
  repetir_ultimo?: boolean;
  alvo?: number; // fator_r
  piso?: number;
  teto?: number | null;
  excedente?: boolean; // piso_percentual: conta só o que passa do fixo (o fixo está em outra linha)
  pessoas?: PessoaRegra[]; // pessoas: valor de cada pessoa por período ("AAAA-MM")
  anuais?: Record<string, number>; // anual_provisionado: ano "AAAA" -> valor do ano (1/12 por mês)
  mensal?: Record<string, number>; // manual: "AAAA-MM" -> valor
  eventos?: EventoPlano[]; // eventos: tabela de feiras
  /** Valores da regra em dólar: convertidos pelo câmbio do Focus do ano, spread do cartão e IOF. */
  moeda?: "brl" | "usd";
  /** Cartão usado para pagar (define o spread); sem cartão, vale o spread médio dos lançamentos. */
  meio_pagamento_id?: string | null;
  /** Não reajusta pela inflação (contrato com valor travado). */
  sem_reajuste?: boolean;
  /** "closer": a linha só começa quando o closer é contratado (gatilho do tempo das sócias). */
  gatilho?: "closer";
};

/** Um evento planejado (feira, congresso): o que é da feira fica em 2.1.8; a viagem, nas contas dela. */
export type EventoPlano = {
  nome: string;
  data: string; // "AAAA-MM"
  inscricao?: number;
  estande?: number;
  patrocinio?: number;
  material?: number;
  outros?: number;
  passagem?: number; // 2.3.7
  hospedagem?: number; // 2.3.8
  alimentacao?: number; // 2.3.8
  obs?: string;
};

export const CONTA_LOCOMOCAO = "2.3.7";
export const CONTA_HOSPEDAGEM = "2.3.8";

/** Partes de um evento: o que fica na feira (2.1.8) e o que vai para a viagem. */
export function partesEvento(e: EventoPlano): { feira: number; locomocao: number; hospedagem: number; total: number } {
  const feira = (e.inscricao ?? 0) + (e.estande ?? 0) + (e.patrocinio ?? 0) + (e.material ?? 0) + (e.outros ?? 0);
  const locomocao = e.passagem ?? 0;
  const hospedagem = (e.hospedagem ?? 0) + (e.alimentacao ?? 0);
  return { feira, locomocao, hospedagem, total: feira + locomocao + hospedagem };
}

/** Provisão do mês: soma dos eventos do ano ÷ 12 (realiza no mês do evento, provisiona no ano todo). */
export function provisaoEventos(eventos: EventoPlano[] | undefined, mes: string) {
  const ano = mes.slice(0, 4);
  const out = { feira: 0, locomocao: 0, hospedagem: 0 };
  for (const e of eventos ?? []) {
    if (!e.data || e.data.slice(0, 4) !== ano) continue;
    const p = partesEvento(e);
    out.feira += p.feira / 12;
    out.locomocao += p.locomocao / 12;
    out.hospedagem += p.hospedagem / 12;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Índices (Focus): inflação e câmbio
// ---------------------------------------------------------------------------------------------

/** Projeções do Boletim Focus guardadas no plano, com a data do boletim usado. */
export type Indices = {
  fonte: string;
  data_referencia: string; // "AAAA-MM-DD" do boletim
  atualizado_em?: string; // quando foi aplicado ao plano
  ipca: Record<string, number>; // "2027" -> 0.0532
  cambio: Record<string, number>; // "2027" -> 5.50 (R$/US$)
  iof_cambio: number; // 0.035 (compra internacional no cartão)
  spread_padrao: number; // spread do cartão quando não há lançamento em dólar para medir
};

/** Focus com dados de 04/12/2026 (boletim publicado em 07/12/2026), medianas do Banco Central. */
export const FOCUS_07_12_2026: Indices = {
  fonte: "Boletim Focus — Banco Central (Expectativas de Mercado, mediana)",
  data_referencia: "2026-12-04",
  ipca: { "2026": 0.05182, "2027": 0.05316, "2028": 0.04022, "2029": 0.04, "2030": 0.04 },
  cambio: { "2026": 5.6, "2027": 5.5, "2028": 5.59, "2029": 5.6, "2030": 5.6 },
  iof_cambio: 0.035,
  spread_padrao: 0.051,
};

/** Valor da série no ano; depois do último ano projetado repete o último (antes do primeiro, o primeiro). */
export function indiceAno(serie: Record<string, number> | undefined, ano: number): number | null {
  const anos = Object.keys(serie ?? {})
    .map(Number)
    .filter((a) => Number.isFinite(a))
    .sort((a, b) => a - b);
  if (!serie || anos.length === 0) return null;
  if (serie[String(ano)] != null) return serie[String(ano)];
  return ano > anos[anos.length - 1] ? serie[String(anos[anos.length - 1])] : serie[String(anos[0])];
}

/** IPCA dos 12 meses que terminam no mês, montado com as projeções anuais (parte de cada ano). */
export function ipca12m(ind: Indices, mes: string): number {
  const [a, m] = mes.split("-").map(Number);
  const atual = indiceAno(ind.ipca, a) ?? 0;
  const anterior = indiceAno(ind.ipca, a - 1) ?? atual;
  return Math.pow(1 + atual, m / 12) * Math.pow(1 + anterior, (12 - m) / 12) - 1;
}

/** Reajustes acumulados a cada aniversário de `desde` até `mes` (pelo IPCA de 12 meses). */
export function fatorAniversarios(ind: Indices, desde: string, mes: string): number {
  const k = mesIndex(desde, mes);
  let f = 1;
  for (let ano = 1; ano * 12 <= k; ano++) f *= 1 + ipca12m(ind, mesDoIndex(desde, ano * 12));
  return f;
}

/** Reajustes de janeiro acumulados depois de `desde` (sem contar o próprio mês) até `mes`. */
export function fatorJaneiros(ind: Indices, desde: string, mes: string): number {
  let f = 1;
  const [a0] = desde.split("-").map(Number);
  const [a1] = mes.split("-").map(Number);
  for (let a = a0 + 1; a <= a1; a++) {
    const jan = `${a}-01`;
    if (jan > desde && jan <= mes) f *= 1 + ipca12m(ind, jan);
  }
  return f;
}

/** Contexto de conversão e reajuste usado pelas regras. */
export type ContextoRegras = {
  indices: Indices | null;
  custosPelaInflacao: boolean;
  inicioPlano: string;
  /** Spread medido por cartão (meio de pagamento) e o médio de todos os lançamentos em dólar. */
  spreadPorMeio: Record<string, number>;
  spreadMedio: number | null;
};

/** R$ por US$ no mês, já com spread do cartão e IOF. */
export function cambioEfetivo(ctx: ContextoRegras, mes: string, meioId?: string | null): number {
  const ind = ctx.indices;
  if (!ind) return 0;
  const dolar = indiceAno(ind.cambio, Number(mes.slice(0, 4))) ?? 0;
  const spread = (meioId ? ctx.spreadPorMeio[meioId] : undefined) ?? ctx.spreadMedio ?? ind.spread_padrao ?? 0;
  return dolar * (1 + spread) * (1 + (ind.iof_cambio ?? 0));
}

export type GrupoRegra = "estrutura" | "evolucao" | "programa";

export type Regra = {
  id: string;
  nome: string;
  grupo: GrupoRegra;
  comportamento: Comportamento;
  parametros: ParametrosRegra;
  data_inicio: string | null;
  data_fim: string | null;
  reajuste_anual_pct: number;
  origem: "atual" | "premissa" | "lacuna";
  e_folha: boolean;
  ativo: boolean;
  ordem: number;
  /** Código do plano de contas (ex.: "1.1.1") — define a linha da DRE. */
  codigo: string | null;
  conta: string | null;
  /** Por que a linha tem esse valor (obrigatório nas linhas lançadas à mão). */
  justificativa?: string | null;
  /** Classificação da conta no plano de contas (fixa entra na reserva de caixa). */
  classificacao?: "fixa" | "variavel" | null;
};

// ---------------------------------------------------------------------------------------------
// Tipos — premissas do plano
// ---------------------------------------------------------------------------------------------

export type Porte = {
  id: string;
  nome: string;
  /** Canais além do primeiro (atacado, varejo, e-commerce). */
  canais: number;
  /** Tem varejo (lojas físicas)? */
  varejo: boolean;
  lojas: number;
  areas: number;
  mensalidade: number;
};

export type RegraHoras = {
  base: number; // 96 h — já inclui 1 canal e 2 áreas
  areas_inclusas: number; // 2
  canal_extra: number; // +8 h por canal além do primeiro
  por_loja: number; // +2 h por loja (varejo como canal a mais, no lugar das 8 h)
  lojas_inclusas_so_varejo: number; // só varejo: até 5 lojas na base
  area_extra: number; // +5 h por área além das inclusas
  horas_mes: number; // 32 h/mês de prestação
};

export type Teste = { mes: string; quantidade: number; porte: string };

export type Fase = {
  nome: string;
  inicio: string; // "AAAA-MM"
  vendas_mes: number; // modo "mrr": vendas mínimas por mês na fase (0 = a fase não vende). Modo "fases": vendas no 1º mês
  crescimento_pct: number; // só no modo "fases": crescimento mensal das vendas dentro da fase
  mix: Record<string, number>; // porte -> peso (%)
};

export type ParcelaPrograma = { mes: string; valor: number };

export type TipoPrograma = "mutuo_conversivel" | "equity" | "subvencao" | "outro";

export type ConversaoMutuo = {
  teto: number; // valuation máximo de conversão
  desconto_pct: number; // desconto sobre o pré-money da rodada (0.25)
  rodada_minima: number; // rodada mínima que dispara a conversão
  prazo_meses: number; // prazo do mútuo
  multiplo_receita: number; // sem rodada: múltiplo da receita dos 12 meses anteriores ao vencimento
  piso: number; // sem rodada: valuation mínimo
  adicional_pct: number; // adicional de aceleração (0.01)
};

export type ProgramaCenario = {
  id: string;
  nome: string;
  tipo: TipoPrograma;
  /** Programa cadastrado em Captação de Investimentos e Fomentos, quando veio de lá. */
  programa_id?: string | null;
  parcelas: ParcelaPrograma[];
  conversao?: ConversaoMutuo;
  valuation_pre?: number; // equity
};

/** Programa aprovado: o custo e o aporte saem da prestação de contas (previsto → negociado →
 * realizado), não de regras do plano. Aporte = parte paga pela subvenção; contrapartida é só custo. */
export type ProgramaExecucao = {
  id: string;
  nome: string;
  custos: Record<string, number>; // "AAAA-MM" -> despesas do programa (subvenção + contrapartida)
  aportes: Record<string, number>; // "AAAA-MM" -> parte paga pelo programa (= despesas da subvenção)
  contrapartidas: Record<string, number>; // "AAAA-MM" -> parte paga pela TFO
};

export type Rodada = { ativa: boolean; mes: string; valor: number; valuation_pre: number };

export const CONVERSAO_WOW: ConversaoMutuo = {
  teto: 5_000_000,
  desconto_pct: 0.25,
  rodada_minima: 500_000,
  prazo_meses: 36,
  multiplo_receita: 1.5,
  piso: 2_500_000,
  adicional_pct: 0.01,
};

export type Premissas = {
  inicio: string; // "AAAA-MM"
  horizonte_meses: number;
  caixa_inicial: number;
  valor_hora_consultoria: number;
  horas: RegraHoras;
  portes: Porte[];
  testes: Teste[];
  meses_teste: number;
  conversao_testes_pct: number; // 1 = 100%
  testes_pagam_consultoria_pct: number; // 0 = consultoria dos testes é gratuita
  fases: Fase[];
  renovacao_anual_pct: number; // fração que renova no aniversário do contrato (0.85)
  /** Churn e crescimento por fase de maturidade (pelo número de clientes). */
  maturidade: Maturidade;
  reajuste_anual_pct: number; // preços (consultoria e mensalidade)
  imposto: { modo: "fixo" | "simples"; aliquota: number };
  incluir_evolucao: boolean;
  regras_desligadas: string[];
  programas: ProgramaCenario[];
  rodada: Rodada;
  /** Como as vendas são calculadas. "mrr": % de crescimento sobre a carteira contratada, que vira número
   * inteiro de clientes (a sobra passa para o mês seguinte) e desacelera até a receita de virada.
   * "fases": vendas do 1º mês da fase × crescimento composto (modelo antigo). */
  crescimento: Crescimento;
  /** Consultoria: produto maduro, cresce à parte e é limitado pela capacidade de entrega. */
  consultoria: ConsultoriaPremissas;
  /** Assinatura vendida sem consultoria: implementação cobrada à parte. */
  assinatura_direta: AssinaturaDireta;
  /** Consultores licenciados: toda assinatura direta é vendida e implantada por um consultor. */
  canal: CanalConsultores;
  closer: GatilhoCloser;
  /** Sócias que vendem sem equipe (contam como usuárias de CRM). */
  socias_vendas: number;
  /** Receita média mensal do ano anterior ao início do plano (para regras com revisão anual). */
  receita_ano_anterior_inicial: number;
  /** Fator R abaixo de 28% no Simples: "anexo_v" aceita o imposto maior; "complementar" soma ao
   * pró-labore o necessário para a folha chegar a 28% da receita dos 12 meses (Anexo III). */
  fator_r_decisao: "anexo_v" | "complementar" | "automatico";
  /** Projeções do Focus usadas no plano (inflação e câmbio), com a data do boletim. */
  indices: Indices | null;
  /** Preços: "fixo" usa reajuste_anual_pct para todos; "ipca" reajusta a tabela em janeiro e cada
   * contrato no aniversário, pelo IPCA projetado. */
  reajuste_precos: "fixo" | "ipca";
  /** Custos de valor fixo reajustam pelo IPCA no aniversário da linha (pró-labore em janeiro). */
  reajuste_custos_ipca: boolean;
  /** Reserva mínima de caixa em meses de custo fixo; as sócias aportam o que faltar (0 = desligado). */
  reserva_caixa_meses: number;
  /** Mês ("AAAA-MM") em que a reserva começa; antes dele as sócias só cobrem caixa negativo. Vazio = desde o início. */
  reserva_caixa_inicio: string | null;
  /** Como cada linha de custo cresce (versão 2, 22/12/2026); versão 1 = lógica anterior. */
  logica: LogicaPlanejamento;
  /** Plano com investimento: como o dinheiro do programa vira gasto e venda. null = sem investimento. */
  investimento: InvestimentoPlano | null;
  /** "automatico": entrou parcela de investimento, a regra age. "desligado": vale o crescimento digitado. */
  investimento_modo: "automatico" | "desligado";
};

export type ConsultoriaPremissas = {
  ativa: boolean; // false = toda venda é consultoria (modelo anterior)
  inicio: string; // "AAAA-MM": primeiro mês com venda de consultoria
  vendas_mes: number; // vendas de consultoria por mês no início
  crescimento_inicial_ano: number; // % ao ano no começo (0.15)
  crescimento_final_ano: number; // % ao ano na receita de virada (0.038 = mercado brasileiro)
  capacidade_simultanea: number; // consultorias em implantação ao mesmo tempo (sócias)
};

export type CanalConsultores = {
  ativo: boolean;
  taxa_franquia: number; // R$ por consultor que entra
  parcelas_taxa: number; // 2 = metade na assinatura, metade no mês seguinte
  /** Meses entre a entrada do consultor (contrato e taxa) e a primeira consultoria dele sozinho:
   * treinamento de 15 dias + 3 meses acompanhando um projeto da TFO. */
  antecedencia_meses: number;
  royalty_pct: number; // sobre a consultoria que o consultor vende (sem a implantação)
  consultorias_por_consultor: number; // consultorias simultâneas que cada consultor atende
  /** No projeto acompanhado, o consultor recebe 1/3 da consultoria (sem a implantação). */
  repasse_projeto_compartilhado: boolean;
  /** Comissão sobre a mensalidade, escalonada pela carteira ativa média de cada consultor. */
  comissao_faixas: { ate: number; pct: number }[];
};

/** Closer contratado quando a consultoria passa de uma parte do tempo das sócias. */
export type GatilhoCloser = {
  automatico: boolean;
  tempo_pct: number; // 0.5 = metade do tempo
  horas_mes_socias: number; // 320 h = 2 sócias × 160 h
};

export type AssinaturaDireta = {
  preco_implantacao: number; // R$ 10 mil
  parcelas: number; // 3
};

export type Crescimento = {
  modo: "mrr" | "fases";
  inicial: number; // % ao mês no começo (0.10)
  final: number; // % ao mês na receita de virada (0.06)
  receita_virada: number; // receita dos últimos 12 meses em que o % chega ao final (R$ 4,8 mi)
};

/** Fase de maturidade da empresa, definida pelo número de clientes pagando (critério TFO). */
export type FaseMaturidade = {
  nome: string;
  a_partir_clientes: number; // clientes pagando mensalidade no mês anterior
  churn_renovacao: number; // fração que NÃO renova no aniversário do contrato (0.215)
  crescimento_mes: number | null; // % ao mês sobre a carteira; null = usa a curva geral
};

/** Churn e crescimento por fase de maturidade. Desligado: vale renovacao_anual_pct e a curva geral. */
export type Maturidade = { ativo: boolean; fases: FaseMaturidade[] };

/** Churn anual por fase: piso da faixa da matriz de benchmarks SaaS brasileiros por estágio
 * (Abstartups, SaaSholic, Baita, Winning Sales) — 5%, 2,5%, 1% e 0,5% ao mês, convertidos para o ano
 * e aplicados uma vez, no aniversário do contrato (decisão das sócias, 11/12/2026). Limites por
 * clientes: premissa provisória da TFO, a confirmar. */
export const MATURIDADE_PADRAO: Maturidade = {
  ativo: false,
  fases: [
    { nome: "Validação", a_partir_clientes: 0, churn_renovacao: 0.46, crescimento_mes: null },
    { nome: "Operação", a_partir_clientes: 20, churn_renovacao: 0.262, crescimento_mes: null },
    { nome: "Tração", a_partir_clientes: 60, churn_renovacao: 0.114, crescimento_mes: null },
    { nome: "Escala", a_partir_clientes: 150, churn_renovacao: 0.058, crescimento_mes: null },
  ],
};

/** Fase de maturidade para um número de clientes (a última cujo limite já foi alcançado). */
export function faseMaturidade(m: Maturidade, clientes: number): FaseMaturidade | null {
  if (!m.ativo || !m.fases.length) return null;
  const ordenadas = [...m.fases].sort((a, b) => a.a_partir_clientes - b.a_partir_clientes);
  let atual = ordenadas[0];
  for (const f of ordenadas) if (clientes + 1e-9 >= f.a_partir_clientes) atual = f;
  return atual;
}

export const PREMISSAS_PADRAO: Premissas = {
  inicio: "2027-01",
  horizonte_meses: 36,
  caixa_inicial: 0,
  valor_hora_consultoria: 400,
  horas: { base: 96, areas_inclusas: 2, canal_extra: 8, por_loja: 2, lojas_inclusas_so_varejo: 5, area_extra: 5, horas_mes: 32 },
  portes: [
    { id: "base", nome: "Base", canais: 0, varejo: false, lojas: 0, areas: 2, mensalidade: 800 },
    { id: "medio", nome: "Médio", canais: 1, varejo: true, lojas: 10, areas: 4, mensalidade: 860 },
    { id: "grande", nome: "Grande", canais: 2, varejo: true, lojas: 10, areas: 4, mensalidade: 920 },
  ],
  testes: [
    { mes: "2027-01", quantidade: 1, porte: "base" },
    { mes: "2027-02", quantidade: 1, porte: "base" },
    { mes: "2027-03", quantidade: 1, porte: "base" },
  ],
  meses_teste: 3,
  conversao_testes_pct: 1,
  testes_pagam_consultoria_pct: 0,
  fases: [
    { nome: "Validação (testes)", inicio: "2027-01", vendas_mes: 0, crescimento_pct: 0, mix: { base: 100, medio: 0, grande: 0 } },
    { nome: "Tração", inicio: "2027-07", vendas_mes: 1, crescimento_pct: 0.08, mix: { base: 60, medio: 30, grande: 10 } },
    { nome: "Go-to-market", inicio: "2028-07", vendas_mes: 3, crescimento_pct: 0.04, mix: { base: 30, medio: 50, grande: 20 } },
  ],
  renovacao_anual_pct: 0.85,
  maturidade: MATURIDADE_PADRAO,
  reajuste_anual_pct: 0.05,
  imposto: { modo: "fixo", aliquota: 0.08 },
  incluir_evolucao: false,
  regras_desligadas: [],
  programas: [],
  rodada: { ativa: false, mes: "2029-07", valor: 1_000_000, valuation_pre: 9_000_000 },
  crescimento: { modo: "mrr", inicial: 0.1, final: 0.06, receita_virada: 4_800_000 },
  socias_vendas: 2,
  receita_ano_anterior_inicial: 0,
  fator_r_decisao: "anexo_v",
  indices: null,
  reajuste_precos: "fixo",
  reajuste_custos_ipca: false,
  reserva_caixa_meses: 0,
  reserva_caixa_inicio: null,
  consultoria: {
    ativa: true,
    inicio: "2027-07",
    vendas_mes: 1,
    crescimento_inicial_ano: 0.15,
    crescimento_final_ano: 0.038,
    capacidade_simultanea: 8,
  },
  assinatura_direta: { preco_implantacao: 10000, parcelas: 3 },
  canal: {
    ativo: false,
    taxa_franquia: 15000,
    parcelas_taxa: 2,
    antecedencia_meses: 4,
    royalty_pct: 0.1,
    consultorias_por_consultor: 4,
    repasse_projeto_compartilhado: true,
    comissao_faixas: [
      { ate: 9, pct: 0.05 },
      { ate: 19, pct: 0.075 },
      { ate: 999999, pct: 0.1 },
    ],
  },
  closer: { automatico: false, tempo_pct: 0.5, horas_mes_socias: 320 },
  logica: LOGICA_PADRAO,
  investimento: null,
  investimento_modo: "automatico",
};

/** Plano gravado antes da curva (22/12/2026): aproveita só a divisão e o custo por venda. */
function investimentoGravado(inv: InvestimentoPlano | null | undefined): Partial<InvestimentoPlano> {
  if (!inv) return {};
  if (Array.isArray(inv.curva)) return inv;
  const { comercial_pct, produto_pct, custo_por_venda } = inv;
  return Object.fromEntries(Object.entries({ comercial_pct, produto_pct, custo_por_venda }).filter(([, v]) => v != null));
}

/** Todo programa de investimento com parcelas aciona a regra sozinho; só sai se for desligado no plano. */
function investimentoDoPlano(p: Partial<Premissas>): Pick<Premissas, "investimento" | "investimento_modo"> {
  const investimento_modo = p.investimento_modo ?? "automatico";
  const programas = programasDeInvestimento(p as Premissas);
  if (investimento_modo === "desligado") return { investimento: null, investimento_modo };
  if (p.logica?.versao === 1 || !programas.length) return { investimento: p.investimento ?? null, investimento_modo };
  // Plano que nunca passou pela regra: o crescimento digitado nele era a estimativa antiga do programa.
  return { investimento: { ...investimentoPadrao(), ignora_crescimento_digitado: !p.investimento, ...investimentoGravado(p.investimento) }, investimento_modo };
}

/** Completa premissas salvas com os padrões (campos novos não quebram planos antigos). */
export function normalizarPremissas(p: Partial<Premissas> | null | undefined): Premissas {
  const base = structuredClone(PREMISSAS_PADRAO);
  if (!p) return base;
  return {
    ...base,
    ...p,
    horas: { ...base.horas, ...(p.horas ?? {}) },
    imposto: { ...base.imposto, ...(p.imposto ?? {}) },
    portes: p.portes ?? base.portes,
    testes: p.testes ?? base.testes,
    fases: p.fases ?? base.fases,
    regras_desligadas: p.regras_desligadas ?? [],
    programas: p.programas ?? [],
    rodada: { ...base.rodada, ...(p.rodada ?? {}) },
    crescimento: { ...base.crescimento, ...(p.crescimento ?? {}) },
    maturidade: {
      ativo: p.maturidade?.ativo ?? base.maturidade.ativo,
      fases: (p.maturidade?.fases ?? base.maturidade.fases).map((f) => ({ ...f, crescimento_mes: f.crescimento_mes ?? null })),
    },
    consultoria: { ...base.consultoria, ...(p.consultoria ?? {}) },
    assinatura_direta: { ...base.assinatura_direta, ...(p.assinatura_direta ?? {}) },
    canal: { ...base.canal, ...(p.canal ?? {}) },
    closer: { ...base.closer, ...(p.closer ?? {}) },
    indices: p.indices ? { ...FOCUS_07_12_2026, ...p.indices } : null,
    logica: normalizarLogica(p.logica),
    ...investimentoDoPlano(p),
  };
}

/** Configuração do produto (global): entra nas premissas do cenário antes do cálculo. */
export type ProdutoConfig = {
  descricao?: string;
  etapas?: string[];
  valor_hora_consultoria: number;
  horas: RegraHoras;
  portes: Porte[];
};

export function aplicarProduto(p: Premissas, produto: ProdutoConfig | null | undefined): Premissas {
  if (!produto) return p;
  return {
    ...p,
    valor_hora_consultoria: produto.valor_hora_consultoria ?? p.valor_hora_consultoria,
    horas: { ...p.horas, ...(produto.horas ?? {}) },
    portes: produto.portes?.length ? produto.portes : p.portes,
  };
}

// ---------------------------------------------------------------------------------------------
// Horas e preço por porte
// ---------------------------------------------------------------------------------------------

/** Horas de consultoria de um porte, pela regra da TFO (09/12/2026). */
export function horasDoPorte(porte: Porte, r: RegraHoras): number {
  let horas = r.base;
  const soVarejo = porte.varejo && porte.canais === 0;
  if (soVarejo) {
    horas += Math.max(0, porte.lojas - r.lojas_inclusas_so_varejo) * r.por_loja;
  } else {
    const canaisSemLoja = porte.varejo ? porte.canais - 1 : porte.canais;
    horas += Math.max(0, canaisSemLoja) * r.canal_extra;
    if (porte.varejo) horas += porte.lojas * r.por_loja;
  }
  horas += Math.max(0, porte.areas - r.areas_inclusas) * r.area_extra;
  return horas;
}

// ---------------------------------------------------------------------------------------------
// Calendário
// ---------------------------------------------------------------------------------------------

export function mesIndex(inicio: string, mes: string): number {
  const [ai, mi] = inicio.split("-").map(Number);
  const [a, m] = mes.split("-").map(Number);
  return (a - ai) * 12 + (m - mi);
}

export function mesDoIndex(inicio: string, idx: number): string {
  const [a, m] = inicio.split("-").map(Number);
  const total = a * 12 + (m - 1) + idx;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]}/${String(a).slice(2)}`;
}

// ---------------------------------------------------------------------------------------------
// Regras de custo
// ---------------------------------------------------------------------------------------------

export type Direcionadores = Record<Direcionador, number>;

/** Valor de uma escala por degraus: faixas explícitas e, depois da última, degraus que podem ir
 * ficando mais largos (fator > 1), para que o custo cresça mais devagar quanto maior a empresa. */
export function valorEscala(x: number, faixas: Faixa[], depois?: Depois): number {
  const ordenadas = [...faixas].sort((a, b) => a.ate - b.ate);
  for (const f of ordenadas) if (x <= f.ate) return f.valor;
  const ultima = ordenadas[ordenadas.length - 1];
  if (!ultima) return 0;
  if (!depois || depois.largura <= 0) return ultima.valor;
  let limite = ultima.ate;
  let largura = depois.largura;
  let valor = ultima.valor;
  let guarda = 0;
  while (x > limite && guarda < 500) {
    limite += largura;
    valor += depois.incremento;
    largura *= depois.fator > 0 ? depois.fator : 1;
    guarda++;
  }
  return valor;
}

/** Linhas que o plano usa. Na lógica 2, o P&D em % da receita vale em todo plano, e as linhas de
 * marketing da evolução saem do plano com investimento (a verba do investimento é quem as paga). */
export function regraEntraNoPlano(r: Regra, p: Premissas): boolean {
  if (r.grupo === "estrutura") return true;
  if (r.grupo !== "evolucao") return false;
  if (p.logica.versao !== 1) {
    if (papelDaRegra(r) === "pd_percentual") return true;
    if (p.investimento) return false;
  }
  return p.incluir_evolucao;
}

/** Linhas calculadas pela lógica, com a conta do plano de contas em que aparecem. */
export const LINHAS_DA_LOGICA = {
  __bdr_clt: { codigo: "2.1.4", nome: "BDR contratado (CLT): salário com encargos e comissão", folha: true },
  __entrega_clt: { codigo: "1.1.3", nome: "Equipe de implantação e CS (CLT)", folha: true },
  __midia_investimento: { codigo: "2.1.1", nome: "Mídia e vendas pagas com o investimento", folha: false },
  __midia_empresa: { codigo: "2.1.1", nome: "Mídia e vendas pagas com o faturamento", folha: false },
  __produto_investimento: { codigo: "2.2.1", nome: "Reforço de produto com o investimento", folha: false },
  __produto_subvencao: { codigo: "2.2.1", nome: "Desenvolvimento pago pela subvenção simulada", folha: false },
} as const;

function ativaNoMes(regra: Regra, mes: string): boolean {
  if (regra.data_inicio && mes < regra.data_inicio.slice(0, 7)) return false;
  if (regra.data_fim && mes > regra.data_fim.slice(0, 7)) return false;
  return true;
}

/** Reajuste da regra no mês: % fixo da própria linha, ou IPCA no aniversário da linha (quando o plano
 * reajusta custos pela inflação). Linhas lançadas por período (cronograma, anual, mês a mês, eventos)
 * já estão no valor de cada época; linhas em dólar seguem o câmbio. */
const REAJUSTA_PELA_INFLACAO: Comportamento[] = ["fixo", "escala", "unitario", "capacidade", "piso_percentual"];
function fatorReajuste(regra: Regra, mes: string, ctx?: ContextoRegras): number {
  if (regra.parametros?.moeda === "usd" || regra.parametros?.sem_reajuste) return 1;
  if (regra.reajuste_anual_pct) {
    if (!regra.data_inicio) return 1;
    const anos = Math.floor(mesIndex(regra.data_inicio.slice(0, 7), mes) / 12);
    return Math.pow(1 + regra.reajuste_anual_pct, Math.max(0, anos));
  }
  if (!ctx?.custosPelaInflacao || !ctx.indices || !REAJUSTA_PELA_INFLACAO.includes(regra.comportamento)) return 1;
  const desde = regra.data_inicio ? regra.data_inicio.slice(0, 7) : ctx.inicioPlano;
  return fatorAniversarios(ctx.indices, desde, mes);
}

/** Pessoas que uma regra de capacidade pede: inteiras + fração da última (para meio período). */
function necessidadeCapacidade(regra: Regra, base: number): { inteiras: number; fracao: number; pessoas: number } {
  const p = regra.parametros ?? {};
  const cap = p.capacidade && p.capacidade > 0 ? p.capacidade : 1;
  const precisa = Math.max(0, base - (p.franquia ?? 0)) / cap;
  const minimo = p.minimo ?? 0;
  if (precisa <= minimo) return { inteiras: minimo, fracao: 0, pessoas: minimo };
  const inteiras = Math.floor(precisa + 1e-9);
  const fracao = precisa - inteiras;
  return { inteiras, fracao: fracao > 1e-9 ? fracao : 0, pessoas: inteiras + (fracao > 1e-9 ? 1 : 0) };
}

/** Pessoas de uma regra de capacidade no mês (0 se a regra não estiver ativa). */
export function pessoasDaRegra(regra: Regra, mes: string, d: Direcionadores): number {
  if (regra.comportamento !== "capacidade" || !ativaNoMes(regra, mes)) return 0;
  const base = (regra.parametros?.base && d[regra.parametros.base]) || 0;
  return necessidadeCapacidade(regra, base).pessoas;
}

/** Custo da regra num mês. `fatorR` traz o que a regra de pró-labore precisa (folha e receita dos
 * 11 meses anteriores); as demais regras ignoram. */
export function custoDaRegra(
  regra: Regra,
  mes: string,
  d: Direcionadores,
  fatorR?: { receita12: number; folhaOutras12: number },
  ctx?: ContextoRegras,
): number {
  if (!ativaNoMes(regra, mes)) return 0;
  const p = regra.parametros ?? {};
  const base = (p.base && d[p.base]) || 0;
  let v = 0;
  switch (regra.comportamento) {
    case "fixo":
      v = p.valor ?? 0;
      break;
    case "escala":
      v = valorEscala(base, p.faixas ?? [], p.depois);
      break;
    case "percentual":
      v = base * (p.percentual ?? 0);
      break;
    case "unitario":
      v = base * (p.valor ?? 0);
      break;
    case "capacidade": {
      const { inteiras, fracao } = necessidadeCapacidade(regra, base);
      const custo = p.custo_por_pessoa ?? 0;
      v = inteiras * custo;
      if (fracao > 1e-9) v += p.custo_meia_pessoa && fracao <= 0.5 + 1e-9 ? p.custo_meia_pessoa : custo;
      break;
    }
    case "piso_percentual": {
      // O fixo reajusta; o % da receita não.
      const piso = valorEscala((p.base_faixas && d[p.base_faixas]) || 0, p.faixas ?? [], p.depois) * fatorReajuste(regra, mes, ctx);
      // excedente: só a parte variável (o fixo fica lançado em outra conta).
      v = p.excedente ? Math.max(0, base * (p.percentual ?? 0) - piso) : Math.max(piso, base * (p.percentual ?? 0));
      return v;
    }
    case "percentual_faixas": {
      const faixas = [...(p.faixas_pct ?? [])].sort((a, b) => a.ate - b.ate);
      const f = faixas.find((x) => base <= x.ate) ?? faixas[faixas.length - 1];
      v = f ? base * f.pct : 0;
      if (p.teto != null && p.teto > 0) v = Math.min(v, p.teto);
      break;
    }
    case "cronograma": {
      const valores = p.valores ?? [];
      if (!p.mes_inicio || valores.length === 0) return 0;
      const idx = mesIndex(p.mes_inicio.slice(0, 7), mes);
      if (idx < 0) return 0;
      if (idx < valores.length) v = valores[idx];
      else v = p.repetir_ultimo ? valores[valores.length - 1] : 0;
      break;
    }
    case "pessoas": {
      // Cada valor vale a partir da data dele; com o plano pela inflação, reajusta todo janeiro seguinte.
      v = 0;
      const inflacao = !!(ctx?.custosPelaInflacao && ctx.indices && !p.sem_reajuste && !regra.reajuste_anual_pct);
      for (const pe of p.pessoas ?? []) {
        if (pe.ate && mes > pe.ate.slice(0, 7)) continue;
        const vigente = [...(pe.valores ?? [])]
          .filter((x) => x.a_partir && x.a_partir.slice(0, 7) <= mes)
          .sort((a, b) => (a.a_partir < b.a_partir ? -1 : 1))
          .pop();
        if (!vigente) continue;
        v += vigente.valor * (inflacao ? fatorJaneiros(ctx!.indices!, vigente.a_partir.slice(0, 7), mes) : 1);
      }
      return v * (inflacao ? 1 : fatorReajuste(regra, mes, ctx));
    }
    case "eventos": {
      const pr = provisaoEventos(p.eventos, mes);
      return pr.feira + pr.locomocao + pr.hospedagem;
    }
    case "anual_provisionado": {
      const anos = Object.keys(p.anuais ?? {}).sort();
      const ano = mes.slice(0, 4);
      let anual = p.anuais?.[ano];
      if (anual == null && p.repetir_ultimo) {
        const anterior = anos.filter((a) => a < ano).pop();
        anual = anterior ? p.anuais![anterior] : undefined;
      }
      v = (anual ?? 0) / 12;
      break;
    }
    case "manual":
      v = p.mensal?.[mes] ?? 0;
      break;
    case "fator_r": {
      // Folha dos 12 meses (11 anteriores + este) precisa ser ≥ alvo × receita dos 12 meses.
      const alvo = p.alvo ?? 0.28;
      const receita12 = (fatorR?.receita12 ?? 0) + d.receita;
      const necessario = alvo * receita12 - (fatorR?.folhaOutras12 ?? 0);
      v = Math.max(p.piso ?? 0, necessario);
      if (p.teto != null && p.teto > 0) v = Math.min(v, p.teto);
      return Math.max(0, v); // pró-labore não reajusta por índice: segue a receita
    }
  }
  if (p.moeda === "usd") return ctx ? v * cambioEfetivo(ctx, mes, p.meio_pagamento_id) : 0;
  return v * fatorReajuste(regra, mes, ctx);
}

// ---------------------------------------------------------------------------------------------
// Linhas da DRE
// ---------------------------------------------------------------------------------------------

export type LinhaDre = "csp" | "sm" | "pd" | "ga" | "marca" | "outros";

export const LINHAS_DRE: { value: LinhaDre; label: string }[] = [
  { value: "csp", label: "Custo do serviço prestado (CSP)" },
  { value: "sm", label: "Vendas e marketing" },
  { value: "pd", label: "Pesquisa e desenvolvimento" },
  { value: "ga", label: "Geral e administrativo" },
  { value: "marca", label: "Marca e lançamento" },
  { value: "outros", label: "Outros" },
];

export function linhaDreDoCodigo(codigo: string | null): LinhaDre {
  if (!codigo) return "outros";
  if (codigo.startsWith("1.1")) return "csp";
  if (codigo.startsWith("2.1")) return "sm";
  if (codigo.startsWith("2.2")) return "pd";
  if (codigo.startsWith("2.3")) return "ga";
  if (codigo.startsWith("2.4")) return "marca";
  return "outros";
}

// ---------------------------------------------------------------------------------------------
// Simulação
// ---------------------------------------------------------------------------------------------

export type MesPlano = {
  mes: string;
  fase: string | null;
  clientesTeste: number;
  clientesImplantacao: number;
  clientesAtivos: number;
  vendasNovas: number;
  saidas: number;
  horasConsultoria: number;
  receitaConsultoria: number;
  receitaMensalidade: number;
  receita: number;
  impostos: number;
  aliquotaImposto: number;
  custos: Record<LinhaDre, number>;
  custoTotal: number;
  porRegra: Record<string, number>;
  resultado: number;
  aportes: number;
  caixaSemProgramas: number;
  caixa: number;
  carteira: number; // clientes contratados (implantação + pagando)
  mrrContratado: number; // carteira × mensalidade (o que vira MRR quando a implantação termina)
  crescimentoAlvo: number; // % planejado no mês (0 quando a fase não vende)
  midiaDaCurva: number; // mídia que a curva de crescimento pede no mês (plano com investimento)
  crescimentoEfetivo: number | null; // % que de fato aconteceu no MRR contratado
  equipeVendas: number;
  fatorR: number | null; // folha ÷ receita dos últimos 12 meses
  receitaImplantacao: number; // implementação das assinaturas diretas
  vendasConsultoria: number;
  vendasDiretas: number;
  regime: "fixo" | "simples_iii" | "simples_v" | "presumido";
  /** Despesas executadas com programas aprovados (linha sinalizada no resultado). */
  custosProgramas: number;
  custosProgramasPor: Record<string, number>; // despesas pagas pela subvenção, por programa
  contrapartidaPor: Record<string, number>; // contrapartida da TFO, por programa
  aportesPor: Record<string, number>; // nome do programa -> aporte do mês
  /** Subvenção reconhecida no mês, no valor das despesas que ela paga (entra no EBITDA com elas). */
  subvencao: number;
  complementoFatorR: number; // pró-labore somado para manter o Anexo III (quando a decisão é complementar)
  /** Capital que as sócias colocam no mês para o caixa não ficar abaixo da reserva mínima. */
  aporteSocias: number;
  /** Reserva mínima do mês (meses de custo fixo). */
  reservaCaixa: number;
  /** Consultorias em andamento (vendas com consultoria ainda em implantação, sem os testes). */
  consultoriasAndamento: number;
  /** Canal de consultores licenciados. */
  consultoriasParceiros: number; // consultorias dos consultores em andamento
  consultoresAtivos: number;
  consultoresNovos: number;
  receitaRoyalties: number;
  receitaFranquias: number;
  repasseParceiros: number; // 1/3 do projeto acompanhado
  comissaoParceiros: number; // comissão escalonada sobre a mensalidade dos clientes dos consultores
  clientesParceiros: number;
  closerAtivo: boolean;
  faseMaturidade: string | null; // fase de maturidade do mês (null = desligado)
  churnRenovacao: number; // % que não renova nos aniversários deste mês
};

export type Diluicao = {
  programa: string;
  tipo: TipoPrograma;
  valor: number;
  comRodada: { valuation: number; pct: number; adicional: number; total: number } | null;
  semRodada: { receita12: number; valuation: number; pct: number; adicional: number; total: number; foraDoHorizonte: boolean } | null;
  equity: number | null;
  vale: "com_rodada" | "sem_rodada" | "equity" | "nao_dilui";
};

export type ResultadoPlano = {
  meses: MesPlano[];
  porte: { id: string; nome: string; horas: number; consultoria: number; mensalidade: number }[];
  ticketMedioMensalidade: number | null;
  valeCaixa: number; // menor caixa acumulado SEM programas (negativo = quanto precisa financiar)
  mesVale: string | null;
  valeComProgramas: number; // menor caixa já com os aportes dos programas
  totalAportes: number;
  /** Total que as sócias colocam no horizonte (capital, não é receita). */
  totalAporteSocias: number;
  diluicoes: Diluicao[];
  breakEven: string | null; // primeiro mês com resultado ≥ 0 que se mantém até o fim
  receitaTotal: number;
  resultadoTotal: number;
  clientesFinal: number;
  regrasUsadas: Regra[];
};

type Coorte = {
  porte: string;
  quantidade: number;
  inicio: number; // mês da venda (índice)
  teste: boolean;
  direta?: boolean; // assinatura vendida sem consultoria
};

export function faseNoMes(fases: Fase[], inicioPlano: string, idx: number): Fase | null {
  const ordenadas = [...fases].sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  let atual: Fase | null = null;
  for (const f of ordenadas) if (mesIndex(inicioPlano, f.inicio) <= idx) atual = f;
  return atual;
}

/** Vendas novas por porte num mês: vendas da fase × crescimento composto × mix da fase. */
function vendasDoMes(p: Premissas, idx: number): Record<string, number> {
  const fase = faseNoMes(p.fases, p.inicio, idx);
  const out: Record<string, number> = {};
  if (!fase) return out;
  const mesesNaFase = idx - mesIndex(p.inicio, fase.inicio);
  const total = fase.vendas_mes * Math.pow(1 + (fase.crescimento_pct || 0), Math.max(0, mesesNaFase));
  const pesos = p.portes.map((po) => Math.max(0, fase.mix[po.id] ?? 0));
  const soma = pesos.reduce((s, x) => s + x, 0);
  if (soma <= 0 || total <= 0) return out;
  p.portes.forEach((po, i) => {
    out[po.id] = (total * pesos[i]) / soma;
  });
  return out;
}

/** % de crescimento do mês: cai em linha reta do inicial ao final conforme a receita dos últimos
 * 12 meses se aproxima da receita de virada; depois dela, fica no final. */
export function taxaDeCrescimento(c: Crescimento, receita12: number): number {
  const prog = c.receita_virada > 0 ? Math.min(1, Math.max(0, receita12 / c.receita_virada)) : 1;
  return c.inicial + (c.final - c.inicial) * prog;
}

/** Clientes contratados de uma coorte num mês (em implantação + pagando), já com renovações. */
function carteiraDaCoorte(c: Coorte, i: number, duracao: number, p: Premissas, renov: (mes: number) => number): number {
  const k = i - c.inicio;
  if (k < 0) return 0;
  const qtdBase = c.teste ? c.quantidade * p.conversao_testes_pct : c.quantidade;
  if (k < duracao) return qtdBase;
  const renovacoes = Math.floor((k - duracao) / 12);
  return qtdBase * sobrevivencia(c.inicio + duracao, renovacoes, renov);
}

/** Fração que segue ativa depois de `renovacoes` aniversários; cada aniversário usa a renovação
 * vigente no mês dele (a fase de maturidade da empresa naquele mês). */
function sobrevivencia(inicioContrato: number, renovacoes: number, renov: (mes: number) => number): number {
  let s = 1;
  for (let r = 1; r <= renovacoes; r++) s *= renov(inicioContrato + 12 * r);
  return s;
}

/** Mês de entrada de cada consultor: o n-ésimo é preciso quando as consultorias dos consultores passam
 * de (n−1) × capacidade; entra `antecedencia_meses` antes (mínimo: início do plano). */
export function agendaConsultores(meses: MesPlano[], canal: CanalConsultores): number[] {
  const cap = Math.max(1, canal.consultorias_por_consultor);
  const entradas: number[] = [];
  let precisa = 0;
  meses.forEach((m, i) => {
    const n = m.consultoriasParceiros > 1e-9 ? Math.ceil(m.consultoriasParceiros / cap - 1e-9) : 0;
    while (precisa < n) {
      precisa++;
      entradas.push(Math.max(0, i - Math.max(0, canal.antecedencia_meses)));
    }
  });
  return entradas;
}

/** Contexto das regras para um plano (para calcular uma linha fora da simulação, ex.: por pessoa). */
export function contextoRegras(
  premissas: Partial<Premissas>,
  cambio: { spreadPorMeio: Record<string, number>; spreadMedio: number | null } = { spreadPorMeio: {}, spreadMedio: null },
): ContextoRegras {
  const p = normalizarPremissas(premissas);
  return {
    indices: p.indices,
    custosPelaInflacao: p.reajuste_custos_ipca,
    inicioPlano: p.inicio,
    spreadPorMeio: cambio.spreadPorMeio,
    spreadMedio: cambio.spreadMedio,
  };
}

/** Programas do plano que são investimento (mútuo, participação…), com parcelas e ainda não aprovados. */
function programasDeInvestimento(p: Premissas, aprovados: Set<string> = new Set()): ProgramaCenario[] {
  return (p.programas ?? []).filter(
    (x) => x.tipo !== "subvencao" && !(x.programa_id && aprovados.has(x.programa_id)) && x.parcelas?.some((y) => y.valor > 0),
  );
}

/** Crescimento ao mês que a curva com investimento pede para um número de clientes pagantes. */
export function taxaDaCurva(curva: number[], m: Maturidade, clientes: number): number {
  const fases = (m.ativo ? m : MATURIDADE_PADRAO).fases;
  let k = 0;
  fases.forEach((f, i) => {
    if (clientes >= f.a_partir_clientes && f.a_partir_clientes >= fases[k].a_partir_clientes) k = i;
  });
  return curva[k] ?? 0;
}

/** Verba total por mês: o dinheiro de cada programa é gasto em partes iguais a partir da 1ª parcela, em
 * `meses` meses (ou no número de parcelas, se for maior). Vale para qualquer programa, sem configurar. */
function verbaPorMes(programas: ProgramaCenario[], meses: number, p: Premissas, n: number): { verba: number[]; inicio: number } | null {
  if (!programas.length) return null;
  const verba: number[] = new Array(n).fill(0);
  let inicio = Infinity;
  for (const prog of programas) {
    const parcelas = prog.parcelas.filter((x) => x.valor > 0);
    const i0 = Math.min(...parcelas.map((x) => mesIndex(p.inicio, x.mes)));
    const total = parcelas.reduce((s, x) => s + x.valor, 0);
    const duracao = Math.max(1, Math.round(meses), parcelas.length);
    inicio = Math.min(inicio, i0);
    for (let k = 0; k < duracao; k++) if (i0 + k >= 0 && i0 + k < n) verba[i0 + k] += total / duracao;
  }
  return { verba, inicio };
}

/** O mesmo plano sem o investimento: é a referência das vendas que já aconteceriam e da prova. */
export function premissasSemInvestimento(p: Premissas): Premissas {
  if (!p.investimento) return p;
  const fora = new Set(programasDeInvestimento(p).map((x) => x.id));
  return {
    ...p,
    investimento: null,
    investimento_modo: "desligado",
    incluir_evolucao: false,
    programas: (p.programas ?? []).filter((x) => !fora.has(x.id)),
    maturidade: p.investimento.ignora_crescimento_digitado
      ? { ...p.maturidade, fases: p.maturidade.fases.map((f) => ({ ...f, crescimento_mes: null })) }
      : p.maturidade,
  };
}

export function simularPlano(
  premissasEntrada: Partial<Premissas>,
  todasRegras: Regra[],
  tributos: ParametrosTributarios = PARAMETROS_TRIBUTARIOS_PADRAO,
  programasAprovados: ProgramaExecucao[] = [],
  cambio: { spreadPorMeio: Record<string, number>; spreadMedio: number | null } = { spreadPorMeio: {}, spreadMedio: null },
): ResultadoPlano {
  const p = normalizarPremissas(premissasEntrada);
  const rodar = (entradas: number[], extra: Interno = {}) => simularMeses(p, todasRegras, tributos, programasAprovados, cambio, entradas, extra);
  // Canal de consultores: primeiro simula para saber quando as consultorias deles começam; cada
  // consultor entra `antecedencia_meses` antes de ser preciso (contrato, treinamento, projeto acompanhado).
  const agenda = (extra: Interno) => (p.canal.ativo ? agendaConsultores(rodar([], extra).meses, p.canal) : []);
  if (p.logica.versao === 1) return rodar(agenda({}));

  // Ordem da lógica 2: vendas (as do plano base + as que o investimento traz) → pessoas (terceirizado
  // ou CLT) → folha e Fator R → pró-labore com o que faltar.
  const aprovados = new Set(programasAprovados.map((x) => x.id));
  const semInvestimento = p.investimento && programasDeInvestimento(p, aprovados).length ? premissasSemInvestimento(p) : null;
  const base = semInvestimento ? simularPlano(semInvestimento, todasRegras, tributos, programasAprovados, cambio).meses : undefined;
  const entradas = agenda({ base });
  if (!p.logica.internalizar) return rodar(entradas, { base });
  const previa = rodar(entradas, { base });
  const ctx = contextoRegras(p, cambio);
  const ativas = todasRegras.filter((r) => r.ativo && !p.regras_desligadas.includes(r.id));
  const pessoas = decidirPessoas(previa.meses, ativas, p.logica, (mes) => reajusteGeral(ctx, mes));
  return pessoas.bdrDesde || pessoas.entregaDesde ? rodar(entradas, { base, pessoas }) : previa;
}

/** Menor % do faturamento em mídia que faz a receita de `ano` chegar à meta; null = não chega nem com 40%. */
export function percentualParaMeta(receitaDoAno: (pct: number) => number, meta: number): number | null {
  let baixo = 0;
  let alto = 0.4;
  if (receitaDoAno(alto) < meta) return null;
  for (let k = 0; k < 9; k++) {
    const meio = (baixo + alto) / 2;
    if (receitaDoAno(meio) >= meta) alto = meio;
    else baixo = meio;
  }
  return Math.ceil(alto * 1000) / 1000;
}

/** Inflação acumulada desde o início do plano (1 quando o plano não reajusta custos). */
function reajusteGeral(ctx: ContextoRegras, mes: string): number {
  return ctx.custosPelaInflacao && ctx.indices ? fatorAniversarios(ctx.indices, ctx.inicioPlano, mes) : 1;
}

type Interno = { base?: MesPlano[]; pessoas?: DecisaoPessoas };

function simularMeses(
  p: Premissas,
  todasRegras: Regra[],
  tributos: ParametrosTributarios,
  programasAprovados: ProgramaExecucao[],
  cambio: { spreadPorMeio: Record<string, number>; spreadMedio: number | null },
  entradas: number[],
  interno: Interno,
): ResultadoPlano {
  const logica2 = p.logica.versao !== 1;
  const inv = interno.base ? p.investimento : null;
  const ctx = contextoRegras(p, cambio);
  // Preço de cada contrato: tabela reajustada em janeiro (o que vale na venda) × reajustes nos
  // aniversários do contrato. No modo "fixo", o % anual vale para todos a partir do início do plano.
  const precoPelaInflacao = p.reajuste_precos === "ipca" && !!p.indices;
  const fatorPreco = (inicioCoorte: number, i: number): number => {
    if (!precoPelaInflacao) return Math.pow(1 + (p.reajuste_anual_pct || 0), Math.floor(i / 12));
    const venda = mesDoIndex(p.inicio, inicioCoorte);
    return fatorJaneiros(p.indices!, p.inicio, venda) * fatorAniversarios(p.indices!, venda, mesDoIndex(p.inicio, i));
  };
  let aliquotaReferencia = p.imposto.aliquota; // para a receita líquida das regras (mês anterior)
  let closerInicio: number | null = null;
  const n = Math.max(1, Math.min(120, p.horizonte_meses));
  const portesInfo = new Map(
    p.portes.map((po) => {
      const horas = horasDoPorte(po, p.horas);
      return [po.id, { porte: po, horas, duracao: Math.max(1, Math.ceil(horas / Math.max(1, p.horas.horas_mes) - 1e-9)) }];
    }),
  );
  const duracaoDe = (c: Coorte) =>
    c.teste ? Math.max(1, p.meses_teste) : c.direta && !p.canal.ativo ? 1 : (portesInfo.get(c.porte)?.duracao ?? 1);
  const consultoriaSeparada = p.crescimento.modo === "mrr" && p.consultoria.ativa;
  let sobraConsultoria = 0;
  let ritmoConsultoria = 0; // vendas de consultoria/mês (sem arredondar), cresce pela taxa anual
  const mensalidadeDe = (porte: string) => portesInfo.get(porte)?.porte.mensalidade ?? 0;

  // Programas aprovados vêm da prestação de contas (custo + aporte); regras do grupo "programa"
  // não entram mais no plano.
  const regras = todasRegras
    .filter((r) => r.ativo)
    .filter((r) => regraEntraNoPlano(r, p))
    .filter((r) => !p.regras_desligadas.includes(r.id))
    .map((r) => (logica2 ? continuarDegraus(r) : r));
  const papeis = new Map(regras.map((r) => [r.id, logica2 ? papelDaRegra(r) : null]));
  const regrasEquipeVendas = regras.filter((r) => r.comportamento === "capacidade" && r.parametros?.equipe === "vendas");

  // Coortes: testes já são conhecidos; vendas são decididas mês a mês.
  const coortes: Coorte[] = [];
  for (const t of p.testes) {
    const i = mesIndex(p.inicio, t.mes);
    if (i >= 0 && i < n && t.quantidade > 0) coortes.push({ porte: t.porte, quantidade: t.quantidade, inicio: i, teste: true });
  }

  const aportesPorMes = new Array(n).fill(0);
  const aportesPorNome: Record<string, number>[] = Array.from({ length: n }, () => ({}));
  const aprovadosIds = new Set(programasAprovados.map((x) => x.id));
  for (const prog of p.programas ?? []) {
    // Programa já aprovado: o aporte vem da prestação de contas, não da simulação.
    if (prog.programa_id && aprovadosIds.has(prog.programa_id)) continue;
    for (const parc of prog.parcelas ?? []) {
      const i = mesIndex(p.inicio, parc.mes);
      if (i >= 0 && i < n) {
        aportesPorMes[i] += parc.valor || 0;
        aportesPorNome[i][prog.nome] = (aportesPorNome[i][prog.nome] ?? 0) + (parc.valor || 0);
      }
    }
  }
  for (const prog of programasAprovados) {
    for (const [mes, v] of Object.entries(prog.aportes)) {
      const i = mesIndex(p.inicio, mes);
      if (i >= 0 && i < n && v) {
        aportesPorMes[i] += v;
        aportesPorNome[i][prog.nome] = (aportesPorNome[i][prog.nome] ?? 0) + v;
      }
    }
  }
  let caixaSemProgramas = p.caixa_inicial;

  // Investimento, na ordem da decisão: primeiro mídia (que traz a venda), depois produto; o que sobra é
  // reserva de caixa. Subvenção simulada paga só desenvolvimento e não traz venda.
  const dinheiro = inv ? verbaPorMes(programasDeInvestimento(p, aprovadosIds), inv.meses, p, n) : null;
  const atraso = Math.max(0, Math.round(inv?.atraso_meses ?? 0));
  const verbaProduto = Array.from({ length: n }, (_, i) => (dinheiro?.verba[i] ?? 0) * (inv?.produto_pct ?? 0));
  const verbaSubvencao = (logica2
    ? verbaPorMes((p.programas ?? []).filter((x) => x.tipo === "subvencao" && !(x.programa_id && aprovadosIds.has(x.programa_id)) && x.parcelas?.some((y) => y.valor > 0)), 12, p, n)?.verba
    : null) ?? new Array<number>(n).fill(0);
  const gastoMidia: number[] = [];
  const midiaDoPrograma: number[] = [];
  const contaDaCurva: number[] = [];
  const vendasPagas: number[] = [];
  let verbaDisponivel = 0;
  let sobraVendaExtra = 0;

  const meses: MesPlano[] = [];
  const historico: { receita: number; folhaOutras: number; folhaFatorR: number }[] = [];
  let caixa = p.caixa_inicial;
  let sobra = 0;
  let carteiraAnterior = 0;
  let mrrContratadoAnterior = 0;
  // Renovação vigente em cada mês: pela fase de maturidade (clientes pagando no mês anterior) ou a geral.
  const renovacaoMes: number[] = [];
  const renov = (m: number) => renovacaoMes[m] ?? p.renovacao_anual_pct;
  let clientesAtivosAnterior = 0;

  for (let i = 0; i < n; i++) {
    const mes = mesDoIndex(p.inicio, i);
    const fase = faseNoMes(p.fases, p.inicio, i);
    const receita12Anterior = historico.slice(-12).reduce((s, h) => s + h.receita, 0);
    const faseMat = faseMaturidade(p.maturidade, clientesAtivosAnterior);
    renovacaoMes[i] = faseMat ? Math.max(0, Math.min(1, 1 - faseMat.churn_renovacao)) : p.renovacao_anual_pct;

    // Vendas do mês
    let taxa = 0;
    let vendasPorPorte: Record<string, number> = {};
    let vendasConsultoriaMes = 0;
    let vendasDiretasMes = 0;
    const distribuir = (qtd: number): Record<string, number> => {
      const out: Record<string, number> = {};
      if (!fase || qtd <= 0) return out;
      const pesos = p.portes.map((po) => Math.max(0, fase.mix[po.id] ?? 0));
      const soma = pesos.reduce((s, x) => s + x, 0);
      if (soma > 0) p.portes.forEach((po, k) => (out[po.id] = (qtd * pesos[k]) / soma));
      return out;
    };
    if (p.crescimento.modo === "fases") {
      vendasPorPorte = vendasDoMes(p, i);
    } else {
      // Consultoria: ritmo próprio, cresce pela taxa anual (maior no começo, depois a do mercado),
      // limitado às consultorias que cabem ao mesmo tempo.
      if (consultoriaSeparada && i >= mesIndex(p.inicio, p.consultoria.inicio)) {
        const anual =
          p.consultoria.crescimento_inicial_ano +
          (p.consultoria.crescimento_final_ano - p.consultoria.crescimento_inicial_ano) *
            (p.crescimento.receita_virada > 0 ? Math.min(1, receita12Anterior / p.crescimento.receita_virada) : 1);
        ritmoConsultoria = ritmoConsultoria === 0 ? p.consultoria.vendas_mes : ritmoConsultoria * Math.pow(1 + anual, 1 / 12);
        const alvo = ritmoConsultoria + sobraConsultoria;
        let v = Math.floor(alvo + 1e-9);
        sobraConsultoria = alvo - v;
        const emImplantacao = coortes
          .filter((c) => !c.teste && !c.direta && i - c.inicio < duracaoDe(c) && i >= c.inicio)
          .reduce((s, c) => s + c.quantidade, 0);
        const vagas = Math.max(0, Math.floor(p.consultoria.capacidade_simultanea - emImplantacao + 1e-9));
        v = Math.min(v, vagas);
        vendasConsultoriaMes = v;
      }
      // Produto: a carteira de assinaturas cresce pelo % do SaaS; o que a consultoria não cobre
      // vira venda direta de assinatura.
      if (fase && fase.vendas_mes > 0) {
        taxa = faseMat?.crescimento_mes ?? taxaDeCrescimento(p.crescimento, receita12Anterior);
        const carteiraAntes = coortes.reduce((s, c) => s + carteiraDaCoorte(c, i, duracaoDe(c), p, renov), 0);
        const necessario = carteiraAnterior * (1 + taxa) + sobra - carteiraAntes;
        let vendas = Math.floor(Math.max(0, necessario) + 1e-9);
        sobra = Math.max(0, necessario - vendas);
        if (vendas < fase.vendas_mes) {
          vendas = fase.vendas_mes;
          sobra = 0;
        }
        if (consultoriaSeparada) {
          vendasDiretasMes = Math.max(0, vendas - vendasConsultoriaMes);
          if (vendasConsultoriaMes >= vendas) sobra = 0;
        } else {
          vendasConsultoriaMes = vendas;
        }
      }
    }
    // Plano com investimento: o que o plano base já venderia fica igual e a empresa passa para a curva de
    // crescimento mais alta. A curva diz quantas vendas faltam; a mídia delas é paga `ciclo` meses antes,
    // primeiro pela verba do programa e depois pelo faturamento, até o limite. O dinheiro limita a curva.
    if (inv && dinheiro && interno.base) {
      const base = interno.base;
      const ciclo = Math.max(1, Math.round(inv.ciclo_meses));
      const novas = Math.floor((vendasPagas[i] ?? 0) + sobraVendaExtra + 1e-9);
      sobraVendaExtra += (vendasPagas[i] ?? 0) - novas;
      vendasConsultoriaMes = base[i].vendasConsultoria;
      vendasDiretasMes = base[i].vendasDiretas + novas;
      verbaDisponivel += (dinheiro.verba[i - atraso] ?? 0) * inv.comercial_pct;
      gastoMidia[i] = 0;
      if (i >= dinheiro.inicio + atraso) {
        const taxaAlvo = taxaDaCurva(inv.curva, p.maturidade, clientesAtivosAnterior);
        // Carteira prevista para o mês da venda: a de hoje, o que o plano base vende e o que já foi pago.
        let prevista = carteiraAnterior + sobraVendaExtra;
        for (let j = i; j < i + ciclo; j++) prevista += (base[j]?.vendasNovas ?? 0) + (j === i ? novas : (vendasPagas[j] ?? 0));
        const faltam = Math.max(0, prevista * taxaAlvo - (base[i + ciclo]?.vendasNovas ?? 0));
        const conta = faltam * inv.custo_por_venda;
        const ultimos = meses.slice(Math.max(0, i - 3), i);
        const faturamento = ultimos.length ? ultimos.reduce((x, m) => x + m.receita, 0) / ultimos.length : 0;
        // Ritmo: a verba é gasta por igual, sem pico; o que não foi usado alonga a largada. Quando ela acaba,
        // a empresa banca o mesmo nível e daí cresce com o faturamento.
        const ritmo = Math.max(...dinheiro.verba.slice(0, i - atraso + 1)) * inv.comercial_pct;
        const daReceita = Math.max(inv.midia_receita_pct * faturamento, gastoMidia[i - 1] ?? 0);
        const gasto = Math.min(conta, Math.max(daReceita, Math.min(ritmo, verbaDisponivel)));
        const doPrograma = Math.min(gasto, verbaDisponivel);
        verbaDisponivel -= doPrograma;
        gastoMidia[i] = gasto;
        midiaDoPrograma[i] = doPrograma;
        contaDaCurva[i] = conta;
        taxa = taxaAlvo;
        if (inv.custo_por_venda > 0) vendasPagas[i + ciclo] = (vendasPagas[i + ciclo] ?? 0) + gastoMidia[i] / inv.custo_por_venda;
      }
    }
    for (const [porte, q] of Object.entries(p.crescimento.modo === "fases" ? vendasPorPorte : distribuir(vendasConsultoriaMes))) {
      if (q > 0) coortes.push({ porte, quantidade: q, inicio: i, teste: false });
    }
    for (const [porte, q] of Object.entries(distribuir(vendasDiretasMes))) {
      if (q > 0) coortes.push({ porte, quantidade: q, inicio: i, teste: false, direta: true });
    }

    let clientesTeste = 0;
    let clientesImplantacao = 0;
    let clientesAtivos = 0;
    let saidas = 0;
    let horas = 0;
    let receitaConsultoria = 0;
    let receitaMensalidade = 0;
    let receitaImplantacao = 0;
    let receitaMensalidadeAno1 = 0;
    let consultoriasAndamento = 0;
    let consultoriasParceiros = 0;
    let receitaRoyalties = 0;
    let receitaMensalidadeParceiros = 0;
    let clientesParceiros = 0;
    let vendasNovas = 0;
    let carteira = 0;
    let mrrContratado = 0;

    for (const c of coortes) {
      const info = portesInfo.get(c.porte);
      if (!info) continue;
      const k = i - c.inicio; // meses desde a venda
      if (k < 0) continue;
      if (k === 0 && !c.teste) vendasNovas += c.quantidade;
      const duracao = duracaoDe(c);
      const naCarteira = carteiraDaCoorte(c, i, duracao, p, renov);
      const reaj = fatorPreco(c.inicio, i);
      carteira += naCarteira;
      mrrContratado += naCarteira * info.porte.mensalidade * reaj;

      // Assinatura direta: implementação em parcelas a partir do mês da venda; mensalidade a partir
      // do mês seguinte.
      if (c.direta) {
        const parcelas = Math.max(1, p.assinatura_direta.parcelas);
        if (k < parcelas) receitaImplantacao += (p.assinatura_direta.preco_implantacao * reaj * c.quantidade) / parcelas;
        if (k < duracao) {
          clientesImplantacao += c.quantidade;
          if (p.canal.ativo) {
            // Consultoria do consultor: não é receita da TFO; a TFO recebe o royalty sobre ela (sem a implantação).
            consultoriasParceiros += c.quantidade;
            const horasMes = Math.min(p.horas.horas_mes, info.horas - k * p.horas.horas_mes);
            const consultoriaMes = horasMes * p.valor_hora_consultoria * reaj - (p.assinatura_direta.preco_implantacao * reaj) / duracao;
            receitaRoyalties += Math.max(0, consultoriaMes) * p.canal.royalty_pct * c.quantidade;
          }
          continue;
        }
      }

      // Implantação: testes duram meses_teste; vendas duram horas/horas_mes. A consultoria é paga
      // em parcelas pelos meses da implantação (horas do mês × valor-hora).
      if (k < duracao) {
        const horasMes = c.teste ? info.horas / duracao : Math.min(p.horas.horas_mes, info.horas - k * p.horas.horas_mes);
        horas += horasMes * c.quantidade;
        const valorHora = p.valor_hora_consultoria * reaj;
        const pagante = c.teste ? p.testes_pagam_consultoria_pct : 1;
        receitaConsultoria += horasMes * valorHora * pagante * c.quantidade;
        if (c.teste) clientesTeste += c.quantidade;
        else {
          clientesImplantacao += c.quantidade;
          consultoriasAndamento += c.quantidade;
        }
        continue;
      }

      // Mensalidade a partir do mês seguinte ao fim da implantação; testes convertem.
      const qtdBase = c.teste ? c.quantidade * p.conversao_testes_pct : c.quantidade;
      const mesesDeContrato = k - duracao;
      const renovacoes = Math.floor(mesesDeContrato / 12);
      const ativos = qtdBase * sobrevivencia(c.inicio + duracao, renovacoes, renov);
      if (renovacoes > 0 && mesesDeContrato % 12 === 0) {
        saidas += qtdBase * sobrevivencia(c.inicio + duracao, renovacoes - 1, renov) - ativos;
      }
      clientesAtivos += ativos;
      receitaMensalidade += ativos * mensalidadeDe(c.porte) * reaj;
      if (mesesDeContrato < 12 && !c.teste) receitaMensalidadeAno1 += ativos * mensalidadeDe(c.porte) * reaj;
      if (c.direta && p.canal.ativo) {
        receitaMensalidadeParceiros += ativos * mensalidadeDe(c.porte) * reaj;
        clientesParceiros += ativos;
      }
    }

    // Clientes em número inteiro, mantendo o total: não existe "30,9 clientes". A carteira contratada e
    // os clientes pagando mensalidade do mês viram inteiro (arredondamento ao mais próximo), preservando
    // o mix entre portes, e cada receita ligada a clientes é recalculada a partir do total arredondado —
    // cliente redondo × preço médio do mix. O inteiro é a base do crescimento do mês seguinte ("arredondar
    // antes"). As vendas novas já saem inteiras do laço; o quebrado nasce do split por porte e da curva de
    // renovação, e some aqui.
    // Base real (fracionária) do mês: o crescimento do mês seguinte continua sobre ela. Arredondar a
    // base e crescer sobre o inteiro empilharia o arredondamento mês a mês e inflaria o plano; aqui o
    // arredondamento vale só para a saída (clientes exibidos e receita do mês), não para a recursão.
    const carteiraReal = carteira;
    const clientesAtivosReal = clientesAtivos;
    const mrrContratadoReal = mrrContratado;
    {
      const inteiro = (x: number) => Math.max(0, Math.round(x));
      const fator = (de: number, para: number) => (de > 1e-9 ? para / de : 1);
      const fPagantes = fator(clientesAtivos, inteiro(clientesAtivos));
      const fCarteira = fator(carteira, inteiro(carteira));
      // Clientes pagando mensalidade: inteiro, e a mensalidade recalculada a partir dele (pagantes
      // redondos × mensalidade média do mix). Só a mensalidade é "cliente × preço".
      clientesAtivos = inteiro(clientesAtivos);
      receitaMensalidade *= fPagantes;
      receitaMensalidadeAno1 *= fPagantes;
      receitaMensalidadeParceiros *= fPagantes;
      clientesParceiros *= fPagantes;
      // Carteira contratada: inteiro, e o MRR contratado (carteira × mensalidade) acompanha.
      carteira = inteiro(carteira);
      mrrContratado *= fCarteira;
      // Consultoria e implementação NÃO são escaladas: são hora × valor e parcelas por coorte, não
      // cliente × preço, e a base de implantação inclui testes isentos — escalar distorceria. Seguem
      // a conta real.
    }

    // Consultores: taxa de franquia na entrada (em parcelas) e repasse de 1/3 do projeto acompanhado.
    let receitaFranquias = 0;
    let repasseParceiros = 0;
    let consultoresNovos = 0;
    let consultoresAtivos = 0;
    if (p.canal.ativo) {
      const parcTaxa = Math.max(1, p.canal.parcelas_taxa);
      const fp = fatorPreco(i, i);
      const base = p.portes[0] ? horasDoPorte(p.portes[0], p.horas) * p.valor_hora_consultoria : 0;
      const repasseTotal = Math.max(0, base - p.assinatura_direta.preco_implantacao) / 3;
      for (const e of entradas) {
        if (e === i) consultoresNovos++;
        if (e <= i) consultoresAtivos++;
        if (i >= e && i < e + parcTaxa) receitaFranquias += (p.canal.taxa_franquia * fp) / parcTaxa;
        // Projeto acompanhado: começa depois dos 15 dias de treinamento e dura 3 meses.
        if (p.canal.repasse_projeto_compartilhado && i > e && i <= e + 3) repasseParceiros += (repasseTotal * fp) / 3;
      }
    }

    const receita = receitaConsultoria + receitaImplantacao + receitaMensalidade + receitaRoyalties + receitaFranquias;
    const [ano] = mes.split("-").map(Number);
    const doAnoAnterior = meses.filter((m) => Number(m.mes.slice(0, 4)) === ano - 1);
    const d: Direcionadores = {
      receita,
      receita_consultoria: receitaConsultoria,
      receita_mensalidade: receitaMensalidade,
      clientes_ativos: clientesAtivos,
      clientes_novos: vendasNovas,
      clientes_implantacao: clientesImplantacao + clientesTeste,
      horas_consultoria: horas,
      notas_fiscais: clientesAtivos + clientesImplantacao,
      receita_12m: historico.slice(-11).reduce((s, h) => s + h.receita, 0) + receita,
      receita_media_ano_anterior: doAnoAnterior.length
        ? doAnoAnterior.reduce((s, m) => s + m.receita, 0) / 12
        : p.receita_ano_anterior_inicial,
      equipe_vendas: 0,
      vendas_consultoria: vendasConsultoriaMes,
      vendas_diretas: vendasDiretasMes,
      receita_produto: receitaMensalidade + receitaImplantacao,
      receita_liquida: receita * (1 - aliquotaReferencia),
      receita_mensalidade_ano1: receitaMensalidadeAno1,
      receita_mensalidade_parceiros: receitaMensalidadeParceiros,
    };
    d.equipe_vendas = p.socias_vendas + regrasEquipeVendas.reduce((s, r) => s + pessoasDaRegra(r, mes, d), 0);

    // Closer: contratado no mês em que a consultoria passa da parte combinada do tempo das sócias.
    if (p.closer.automatico && closerInicio === null && horas >= p.closer.tempo_pct * p.closer.horas_mes_socias - 1e-9) closerInicio = i;
    const closerAtivo = closerInicio !== null && i >= closerInicio;

    // Primeiro as regras que não são pró-labore pelo Fator R (a folha delas entra no cálculo).
    const porRegra: Record<string, number> = {};
    const custos: Record<LinhaDre, number> = { csp: 0, sm: 0, pd: 0, ga: 0, marca: 0, outros: 0 };
    let folhaOutras = 0;
    for (const r of regras) {
      if (r.comportamento === "fator_r") continue;
      if (r.comportamento === "eventos") {
        // A feira fica na conta da regra; a viagem vai para locomoção e hospedagem.
        const pr = ativaNoMes(r, mes) ? provisaoEventos(r.parametros?.eventos, mes) : { feira: 0, locomocao: 0, hospedagem: 0 };
        porRegra[r.id] = pr.feira;
        porRegra[`${r.id}|${CONTA_LOCOMOCAO}`] = pr.locomocao;
        porRegra[`${r.id}|${CONTA_HOSPEDAGEM}`] = pr.hospedagem;
        custos[linhaDreDoCodigo(r.codigo)] += pr.feira;
        custos[linhaDreDoCodigo(CONTA_LOCOMOCAO)] += pr.locomocao;
        custos[linhaDreDoCodigo(CONTA_HOSPEDAGEM)] += pr.hospedagem;
        continue;
      }
      const papel = papeis.get(r.id);
      let v = r.parametros?.gatilho === "closer" && !closerAtivo ? 0 : custoDaRegra(r, mes, d, undefined, ctx);
      if (papel === "midia_excedente") v = 0; // tráfego pago só existe com investimento
      else if (papel === "pd_percentual" && ativaNoMes(r, mes))
        v = pdDoMes(d.receita_liquida, d.receita_12m * (1 - aliquotaReferencia), p.logica, reajusteGeral(ctx, mes));
      else if (papel === "bdr") {
        if (interno.pessoas?.bdr[i] != null) v = 0;
        else if (p.logica.bdr_vendas === "socias") v = custoDaRegra(r, mes, { ...d, clientes_novos: d.vendas_consultoria }, undefined, ctx);
      } else if ((papel === "implantacao" || papel === "cs") && interno.pessoas?.entrega[i] != null) v = 0;
      porRegra[r.id] = v;
      custos[linhaDreDoCodigo(r.codigo)] += v;
      if (r.e_folha) folhaOutras += v;
    }
    // Linhas que a lógica calcula sozinha (não são regras cadastradas).
    const lancar = (id: keyof typeof LINHAS_DA_LOGICA, v: number) => {
      if (!v) return;
      porRegra[id] = v;
      custos[linhaDreDoCodigo(LINHAS_DA_LOGICA[id].codigo)] += v;
      if (LINHAS_DA_LOGICA[id].folha) folhaOutras += v;
    };
    lancar("__bdr_clt", interno.pessoas?.bdr[i] ?? 0);
    lancar("__entrega_clt", interno.pessoas?.entrega[i] ?? 0);
    lancar("__midia_investimento", midiaDoPrograma[i] ?? 0);
    lancar("__midia_empresa", Math.max(0, (gastoMidia[i] ?? 0) - (midiaDoPrograma[i] ?? 0)));
    // A parte de produto do investimento paga primeiro o P&D que o plano já tem; só vira gasto novo no
    // mês em que esse P&D é menor que ela.
    lancar("__produto_investimento", Math.max(0, verbaProduto[i] - custos.pd));
    lancar("__produto_subvencao", verbaSubvencao[i]);
    const ult = historico.slice(-11);
    const receita12 = ult.reduce((s, h) => s + h.receita, 0);
    const folhaOutras12 = ult.reduce((s, h) => s + h.folhaOutras + h.folhaFatorR, 0) + folhaOutras;
    let folhaFatorR = 0;
    for (const r of regras) {
      if (r.comportamento !== "fator_r") continue;
      const v = custoDaRegra(r, mes, d, { receita12, folhaOutras12 }, ctx);
      porRegra[r.id] = v;
      custos[linhaDreDoCodigo(r.codigo)] += v;
      folhaFatorR += v;
    }
    // Decisão do Fator R: complementar o pró-labore para a folha chegar a 28% da receita dos 12 meses
    // enquanto a empresa está no Simples.
    // "automatico": complementa só no mês em que manter a folha no ritmo de 28% da receita custa menos
    // que a diferença de imposto entre o Anexo V e o Anexo III.
    let complementoFatorR = 0;
    if (p.imposto.modo === "simples" && p.fator_r_decisao !== "anexo_v") {
      const receita12ComEste = receita12 + receita;
      if (receita12ComEste > 0 && receita12ComEste <= LIMITE_SIMPLES_ANUAL) {
        complementoFatorR = Math.max(0, 0.28 * receita12ComEste - (folhaOutras12 + folhaFatorR));
        if (complementoFatorR > 0 && p.fator_r_decisao === "automatico") {
          const folha12Atual = folhaOutras12 + folhaFatorR;
          const impostoV = calcularImpostoSimples(receita, receita12ComEste, folha12Atual / receita12ComEste).impostoMensal;
          const impostoIII = calcularImpostoSimples(receita, receita12ComEste, 0.28).impostoMensal;
          const custoNoRitmo = Math.max(0, 0.28 * receita - (folhaOutras + folhaFatorR));
          if (custoNoRitmo + impostoIII >= impostoV) complementoFatorR = 0;
        }
        if (complementoFatorR > 0) {
          porRegra.__complemento_fator_r = complementoFatorR;
          custos.ga += complementoFatorR;
          folhaFatorR += complementoFatorR;
        }
      }
    }
    historico.push({ receita, folhaOutras, folhaFatorR });
    const h12 = historico.slice(-12);
    const rbt12 = h12.reduce((s, h) => s + h.receita, 0);
    const folha12 = h12.reduce((s, h) => s + h.folhaOutras + h.folhaFatorR, 0);
    const fatorR = rbt12 > 0 ? folha12 / rbt12 : null;

    const custosProgramasPor: Record<string, number> = {};
    const contrapartidaPor: Record<string, number> = {};
    let custosProgramas = 0;
    for (const prog of programasAprovados) {
      const contra = prog.contrapartidas?.[mes] ?? 0;
      const sub = (prog.custos[mes] ?? 0) - contra;
      if (sub) custosProgramasPor[prog.nome] = (custosProgramasPor[prog.nome] ?? 0) + sub;
      if (contra) contrapartidaPor[prog.nome] = (contrapartidaPor[prog.nome] ?? 0) + contra;
      custosProgramas += sub + contra;
    }
    if (repasseParceiros > 0) {
      porRegra.__repasse_parceiros = repasseParceiros;
      custos.sm += repasseParceiros;
    }
    // Comissão dos consultores: faixa pela carteira média de quem já atende sozinho.
    let comissaoParceiros = 0;
    if (p.canal.ativo && receitaMensalidadeParceiros > 0) {
      const atendendo = Math.max(1, entradas.filter((e) => e + p.canal.antecedencia_meses <= i).length);
      const media = clientesParceiros / atendendo;
      const faixas = [...p.canal.comissao_faixas].sort((a, b) => a.ate - b.ate);
      const f = faixas.find((x) => media <= x.ate) ?? faixas[faixas.length - 1];
      comissaoParceiros = receitaMensalidadeParceiros * (f?.pct ?? 0);
      porRegra.__comissao_parceiros = comissaoParceiros;
      custos.sm += comissaoParceiros;
    }
    const custoTotal = Object.values(custos).reduce((s, x) => s + x, 0);

    // Imposto: alíquota fixa, ou Simples (Fator R decide Anexo III ou V) até R$ 4,8 mi de receita em
    // 12 meses; acima disso, lucro presumido com a transição da reforma (CBS a partir de 2027, IBS
    // entrando de 2029 a 2032), com crédito sobre compras de fornecedores.
    let aliquota = p.imposto.aliquota;
    let impostos = receita * aliquota;
    let regime: MesPlano["regime"] = "fixo";
    if (p.imposto.modo === "simples") {
      if (rbt12 <= LIMITE_SIMPLES_ANUAL) {
        // Sem receita nos 12 meses não há Fator R a medir (nem imposto): conta como Anexo III.
        const simples = calcularImpostoSimples(receita, rbt12, fatorR ?? 1);
        aliquota = simples.aliquotaEfetiva;
        impostos = simples.impostoMensal;
        regime = simples.anexo === "III" ? "simples_iii" : "simples_v";
      } else {
        const folhaMes = folhaOutras + folhaFatorR;
        const pos = calcularTributosPosSimples(receita, Math.max(0, custoTotal + custosProgramas - folhaMes), ano, tributos);
        impostos = pos.deducoes + pos.irpjCsll;
        aliquota = receita > 0 ? impostos / receita : 0;
        regime = "presumido";
      }
    }

    // Subvenção entra no EBITDA junto da despesa que ela paga (CFC 1.143/08). No caixa ela já está nos
    // aportes, por isso sai da conta do caixa para não somar duas vezes.
    const subvencao = logica2
      ? Object.values(custosProgramasPor).reduce((s, x) => s + x, 0) + verbaSubvencao[i]
      : 0;
    const resultado = receita - impostos - custoTotal - custosProgramas + subvencao;
    const aportes = aportesPorMes[i];
    caixaSemProgramas += resultado - subvencao;
    caixa += resultado - subvencao + aportes;
    if (receita > 0) aliquotaReferencia = aliquota;

    // Reserva mínima: meses de custo fixo (contas classificadas como fixas no plano de contas). O que
    // faltar para o caixa chegar nela entra como capital das sócias.
    let reservaCaixa = 0;
    let aporteSocias = 0;
    if (p.reserva_caixa_meses > 0) {
      const custoFixo =
        regras.filter((r) => r.classificacao === "fixa").reduce((s, r) => s + (porRegra[r.id] ?? 0), 0) +
        complementoFatorR +
        (interno.pessoas?.bdr[i] ?? 0) +
        (interno.pessoas?.entrega[i] ?? 0);
      reservaCaixa = !p.reserva_caixa_inicio || mes >= p.reserva_caixa_inicio ? p.reserva_caixa_meses * custoFixo : 0;
      if (caixa < reservaCaixa) {
        aporteSocias = reservaCaixa - caixa;
        caixa += aporteSocias;
      }
    }

    meses.push({
      mes,
      fase: fase?.nome ?? null,
      clientesTeste,
      clientesImplantacao,
      clientesAtivos,
      vendasNovas,
      saidas,
      horasConsultoria: horas,
      receitaConsultoria,
      receitaMensalidade,
      receita,
      impostos,
      aliquotaImposto: aliquota,
      custos,
      custoTotal,
      porRegra,
      resultado,
      aportes,
      caixaSemProgramas,
      caixa,
      carteira,
      mrrContratado,
      crescimentoAlvo: taxa,
      midiaDaCurva: contaDaCurva[i] ?? 0,
      crescimentoEfetivo: mrrContratadoAnterior > 0 ? mrrContratado / mrrContratadoAnterior - 1 : null,
      equipeVendas: d.equipe_vendas,
      fatorR,
      receitaImplantacao,
      vendasConsultoria: vendasConsultoriaMes,
      vendasDiretas: vendasDiretasMes,
      regime,
      custosProgramas,
      custosProgramasPor,
      contrapartidaPor,
      aportesPor: aportesPorNome[i],
      subvencao,
      complementoFatorR,
      aporteSocias,
      reservaCaixa,
      consultoriasAndamento,
      consultoriasParceiros,
      consultoresAtivos,
      consultoresNovos,
      receitaRoyalties,
      receitaFranquias,
      repasseParceiros,
      comissaoParceiros,
      clientesParceiros,
      closerAtivo,
      faseMaturidade: faseMat?.nome ?? null,
      churnRenovacao: 1 - renovacaoMes[i],
    });
    carteiraAnterior = carteiraReal;
    mrrContratadoAnterior = mrrContratadoReal;
    clientesAtivosAnterior = clientesAtivosReal;
  }

  let valeCaixa = Math.min(p.caixa_inicial, ...meses.map((m) => m.caixaSemProgramas));
  let mesVale: string | null = null;
  for (const m of meses) if (m.caixaSemProgramas === valeCaixa && mesVale === null) mesVale = m.mes;
  if (valeCaixa >= 0) mesVale = null;
  valeCaixa = Math.min(0, valeCaixa);
  const valeComProgramas = Math.min(0, p.caixa_inicial, ...meses.map((m) => m.caixa));
  const diluicoes = (p.programas ?? []).map((prog) => calcularDiluicao(prog, p, meses));

  let breakEven: string | null = null;
  for (let i = meses.length - 1; i >= 0; i--) {
    if (meses[i].resultado >= 0) breakEven = meses[i].mes;
    else break;
  }

  // Ticket médio de mensalidade pelo mix da última fase.
  const ultimaFase = [...p.fases].sort((a, b) => (a.inicio < b.inicio ? -1 : 1)).pop();
  let ticketMedioMensalidade: number | null = null;
  if (ultimaFase) {
    const pesos = p.portes.map((po) => Math.max(0, ultimaFase.mix[po.id] ?? 0));
    const soma = pesos.reduce((s, x) => s + x, 0);
    if (soma > 0) ticketMedioMensalidade = p.portes.reduce((s, po, i) => s + (po.mensalidade * pesos[i]) / soma, 0);
  }

  return {
    meses,
    porte: p.portes.map((po) => {
      const info = portesInfo.get(po.id)!;
      return { id: po.id, nome: po.nome, horas: info.horas, consultoria: info.horas * p.valor_hora_consultoria, mensalidade: po.mensalidade };
    }),
    ticketMedioMensalidade,
    valeCaixa,
    mesVale,
    valeComProgramas,
    totalAportes: aportesPorMes.reduce((a, b) => a + b, 0),
    totalAporteSocias: meses.reduce((s, m) => s + m.aporteSocias, 0),
    diluicoes,
    breakEven,
    receitaTotal: meses.reduce((s, m) => s + m.receita, 0),
    resultadoTotal: meses.reduce((s, m) => s + m.resultado, 0),
    clientesFinal: meses[meses.length - 1]?.clientesAtivos ?? 0,
    regrasUsadas: regras,
  };
}

// ---------------------------------------------------------------------------------------------
// Diluição dos programas
// ---------------------------------------------------------------------------------------------

export function calcularDiluicao(prog: ProgramaCenario, p: Premissas, meses: MesPlano[]): Diluicao {
  const valor = (prog.parcelas ?? []).reduce((s, x) => s + (x.valor || 0), 0);
  const base: Diluicao = { programa: prog.nome, tipo: prog.tipo, valor, comRodada: null, semRodada: null, equity: null, vale: "nao_dilui" };
  if (valor <= 0) return base;

  if (prog.tipo === "equity") {
    const pre = prog.valuation_pre ?? 0;
    return { ...base, equity: pre > 0 ? valor / (pre + valor) : null, vale: "equity" };
  }
  if (prog.tipo !== "mutuo_conversivel" || !prog.conversao) return base;

  const c = prog.conversao;
  const primeiro = [...(prog.parcelas ?? [])].sort((a, b) => (a.mes < b.mes ? -1 : 1))[0]?.mes ?? p.inicio;
  const vencimento = mesIndex(p.inicio, primeiro) + c.prazo_meses;

  // Com rodada: menor valor entre o teto e o pré-money com desconto; o adicional é diluído pela rodada.
  let comRodada: Diluicao["comRodada"] = null;
  const r = p.rodada;
  if (r && r.ativa && r.valor >= c.rodada_minima && r.valuation_pre > 0) {
    const valuation = Math.min(c.teto, r.valuation_pre * (1 - c.desconto_pct));
    const pct = valor / valuation;
    const fatiaRodada = r.valor / (r.valuation_pre + r.valor);
    const adicional = c.adicional_pct * (1 - fatiaRodada);
    comRodada = { valuation, pct, adicional, total: pct + adicional };
  }

  // Sem rodada: múltiplo da receita dos 12 meses antes do vencimento, entre piso e teto.
  const fim = Math.min(vencimento, meses.length);
  const janela = meses.slice(Math.max(0, fim - 12), fim);
  const receita12 = janela.reduce((s, m) => s + m.receita, 0);
  const valuationSem = Math.min(c.teto, Math.max(c.piso, c.multiplo_receita * receita12));
  const pctSem = valor / valuationSem;
  const semRodada = {
    receita12,
    valuation: valuationSem,
    pct: pctSem,
    adicional: c.adicional_pct,
    total: pctSem + c.adicional_pct,
    foraDoHorizonte: vencimento > meses.length,
  };

  const rodadaNoPrazo = !!(r && r.ativa && mesIndex(p.inicio, r.mes) <= vencimento && comRodada);
  return { ...base, comRodada, semRodada, vale: rodadaNoPrazo ? "com_rodada" : "sem_rodada" };
}

// ---------------------------------------------------------------------------------------------
// Indicadores
// ---------------------------------------------------------------------------------------------

export type Indicadores = {
  mrrFim: number;
  arrFim: number;
  clientesFim: number;
  ticketMensalidade: number | null;
  receitaTotal: number;
  resultadoTotal: number;
  margemBrutaPct: number | null; // (receita líquida − CSP) / receita líquida
  margemResultadoPct: number | null;
  vendasTotal: number;
  cac: number | null; // vendas e marketing ÷ vendas novas
  churnMensal: number;
  vidaMediaMeses: number | null;
  ltv: number | null; // mensalidade × margem bruta × vida média + consultoria média × margem bruta
  ltvCac: number | null;
  horasConsultoriaFim: number;
  consultorasNecessarias: number; // horas do último mês ÷ 160 h
  breakEven: string | null;
  necessidadeCaixa: number;
  cacPaybackMeses: number | null; // meses de mensalidade (com margem bruta) para pagar o CAC
  burnMultiple: number | null; // último ano: caixa queimado ÷ ARR novo líquido (null = não queima caixa)
  crescimentoMedioMes: number | null; // MRR contratado, média mensal do último ano
  mesesAbaixoFatorR: number; // meses com folha abaixo de 28% da receita (Anexo V do Simples)
  primeiroMesAbaixoFatorR: string | null;
};

export type IndicadorAno = {
  ano: string;
  receita: number;
  resultado: number;
  caixaFim: number;
  mrrFim: number;
  clientesFim: number;
  carteiraFim: number;
  vendas: number;
  crescimentoMedioMes: number | null;
  burnMultiple: number | null;
  margemBruta: number | null; // sobre a receita líquida
  ebitda: number;
  aporteSocias: number;
};

function crescimentoMedio(inicio: number, fim: number, meses: number): number | null {
  if (inicio <= 0 || fim <= 0 || meses <= 0) return null;
  return Math.pow(fim / inicio, 1 / meses) - 1;
}

function burn(fatia: MesPlano[], mrrAntes: number): number | null {
  const queima = -fatia.reduce((s, m) => s + m.resultado, 0);
  if (queima <= 0) return null;
  const arrNovo = ((fatia[fatia.length - 1]?.receitaMensalidade ?? 0) - mrrAntes) * 12;
  return arrNovo > 0 ? queima / arrNovo : Infinity;
}

/** Margem bruta de um período: (receita − impostos − CSP) ÷ (receita − impostos). */
export function margemBrutaDe(meses: MesPlano[]): number | null {
  const liq = meses.reduce((s, m) => s + m.receita - m.impostos, 0);
  const csp = meses.reduce((s, m) => s + m.custos.csp, 0);
  return liq > 0 ? (liq - csp) / liq : null;
}

export function indicadoresPorAno(r: ResultadoPlano): IndicadorAno[] {
  const out: IndicadorAno[] = [];
  const m = r.meses;
  for (let a = 0; a * 12 < m.length; a++) {
    const fatia = m.slice(a * 12, a * 12 + 12);
    const antes = a > 0 ? m[a * 12 - 1] : null;
    const ult = fatia[fatia.length - 1];
    out.push({
      ano: fatia[0].mes.slice(0, 4),
      receita: fatia.reduce((s, x) => s + x.receita, 0),
      resultado: fatia.reduce((s, x) => s + x.resultado, 0),
      caixaFim: ult.caixa,
      mrrFim: ult.receitaMensalidade,
      clientesFim: ult.clientesAtivos,
      carteiraFim: ult.carteira,
      vendas: fatia.reduce((s, x) => s + x.vendasNovas, 0),
      crescimentoMedioMes: crescimentoMedio(antes?.mrrContratado ?? fatia[0].mrrContratado, ult.mrrContratado, antes ? 12 : fatia.length - 1),
      burnMultiple: burn(fatia, antes?.receitaMensalidade ?? 0),
      margemBruta: margemBrutaDe(fatia),
      ebitda: fatia.reduce((s, x) => s + x.resultado, 0),
      aporteSocias: fatia.reduce((s, x) => s + x.aporteSocias, 0),
    });
  }
  return out;
}

export function calcularIndicadores(r: ResultadoPlano, p: Premissas): Indicadores {
  const m = r.meses;
  const ultimo = m[m.length - 1];
  const receitaTotal = r.receitaTotal;
  const impostos = m.reduce((s, x) => s + x.impostos, 0);
  const csp = m.reduce((s, x) => s + x.custos.csp, 0);
  const sm = m.reduce((s, x) => s + x.custos.sm, 0);
  const vendasTotal = m.reduce((s, x) => s + x.vendasNovas, 0);
  const receitaLiquida = receitaTotal - impostos;
  const margemBrutaPct = receitaLiquida > 0 ? (receitaLiquida - csp) / receitaLiquida : null;
  const ticket = ultimo && ultimo.clientesAtivos > 0 ? ultimo.receitaMensalidade / ultimo.clientesAtivos : r.ticketMedioMensalidade;
  // Churn vigente no fim do plano (pela fase de maturidade, quando ligada).
  const renovacaoFim = ultimo ? 1 - ultimo.churnRenovacao : p.renovacao_anual_pct;
  const churnMensal = 1 - Math.pow(Math.max(0, Math.min(1, renovacaoFim)), 1 / 12);
  const vidaMediaMeses = churnMensal > 0 ? Math.min(120, 1 / churnMensal) : 120;
  const consultoriaMedia = r.porte.length ? r.porte.reduce((s, x) => s + x.consultoria, 0) / r.porte.length : 0;
  const ltv = ticket != null && margemBrutaPct != null ? (ticket * vidaMediaMeses + consultoriaMedia) * margemBrutaPct : null;
  const cac = vendasTotal > 0 ? sm / vendasTotal : null;
  const abaixo = m.filter((x) => x.fatorR != null && x.receita > 0 && x.fatorR < 0.28);
  return {
    mrrFim: ultimo?.receitaMensalidade ?? 0,
    arrFim: (ultimo?.receitaMensalidade ?? 0) * 12,
    clientesFim: ultimo?.clientesAtivos ?? 0,
    ticketMensalidade: ticket ?? null,
    receitaTotal,
    resultadoTotal: r.resultadoTotal,
    margemBrutaPct,
    margemResultadoPct: receitaTotal > 0 ? r.resultadoTotal / receitaTotal : null,
    vendasTotal,
    cac,
    churnMensal,
    vidaMediaMeses,
    ltv,
    ltvCac: ltv != null && cac && cac > 0 ? ltv / cac : null,
    horasConsultoriaFim: ultimo?.horasConsultoria ?? 0,
    consultorasNecessarias: (ultimo?.horasConsultoria ?? 0) / 160,
    breakEven: r.breakEven,
    necessidadeCaixa: -r.valeCaixa,
    cacPaybackMeses: cac != null && ticket != null && margemBrutaPct != null && ticket * margemBrutaPct > 0 ? cac / (ticket * margemBrutaPct) : null,
    burnMultiple: m.length >= 12 ? burn(m.slice(-12), m[m.length - 13]?.receitaMensalidade ?? 0) : null,
    crescimentoMedioMes: m.length >= 13 ? crescimentoMedio(m[m.length - 13].mrrContratado, ultimo.mrrContratado, 12) : null,
    mesesAbaixoFatorR: abaixo.length,
    primeiroMesAbaixoFatorR: abaixo[0]?.mes ?? null,
  };
}

/**
 * Plano mestre — motor de cálculo.
 *
 * Um plano só da empresa: as premissas de venda (testes, vendas por fase, mix de porte, preço,
 * renovação) geram os direcionadores de cada mês (clientes ativos, novos, horas de consultoria,
 * receita). Cada linha de custo tem uma regra (pm_regras) que diz como ela cresce a partir desses
 * direcionadores — o cálculo é refeito inteiro a cada mudança, nada fica gravado mês a mês.
 */
import { calcularImpostoSimples } from "@/lib/impostos";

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
  | "notas_fiscais";

export const DIRECIONADORES: { value: Direcionador; label: string; unidade: "R$" | "un" | "h" }[] = [
  { value: "receita", label: "Receita total do mês", unidade: "R$" },
  { value: "receita_consultoria", label: "Receita de consultoria do mês", unidade: "R$" },
  { value: "receita_mensalidade", label: "Receita de mensalidades do mês", unidade: "R$" },
  { value: "clientes_ativos", label: "Clientes pagando mensalidade", unidade: "un" },
  { value: "clientes_novos", label: "Vendas novas no mês", unidade: "un" },
  { value: "clientes_implantacao", label: "Clientes em implantação (consultoria)", unidade: "un" },
  { value: "horas_consultoria", label: "Horas de consultoria entregues no mês", unidade: "h" },
  { value: "notas_fiscais", label: "Notas fiscais emitidas no mês", unidade: "un" },
];

export type Comportamento = "fixo" | "escala" | "percentual" | "unitario" | "capacidade" | "cronograma" | "fator_r";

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
    value: "fator_r",
    label: "Pró-labore pelo Fator R",
    ajuda: "Pró-labore mínimo para a folha dos últimos 12 meses chegar ao alvo (28%) da receita — mantém a empresa no Anexo III do Simples.",
  },
];

export type Faixa = { ate: number; valor: number };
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
  mes_inicio?: string; // cronograma "AAAA-MM-01"
  valores?: number[];
  repetir_ultimo?: boolean;
  alvo?: number; // fator_r
  piso?: number;
  teto?: number | null;
};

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
  vendas_mes: number; // vendas no primeiro mês da fase
  crescimento_pct: number; // crescimento mensal das vendas dentro da fase (0.05 = 5%)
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
  reajuste_anual_pct: number; // preços (consultoria e mensalidade)
  imposto: { modo: "fixo" | "simples"; aliquota: number };
  incluir_evolucao: boolean;
  regras_desligadas: string[];
  programas: ProgramaCenario[];
  rodada: Rodada;
};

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
  reajuste_anual_pct: 0.05,
  imposto: { modo: "fixo", aliquota: 0.08 },
  incluir_evolucao: false,
  regras_desligadas: [],
  programas: [],
  rodada: { ativa: false, mes: "2029-07", valor: 1_000_000, valuation_pre: 9_000_000 },
};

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

function ativaNoMes(regra: Regra, mes: string): boolean {
  if (regra.data_inicio && mes < regra.data_inicio.slice(0, 7)) return false;
  if (regra.data_fim && mes > regra.data_fim.slice(0, 7)) return false;
  return true;
}

function fatorReajuste(regra: Regra, mes: string): number {
  if (!regra.reajuste_anual_pct || !regra.data_inicio) return 1;
  const anos = Math.floor(mesIndex(regra.data_inicio.slice(0, 7), mes) / 12);
  return Math.pow(1 + regra.reajuste_anual_pct, Math.max(0, anos));
}

/** Custo da regra num mês. `fatorR` traz o que a regra de pró-labore precisa (folha e receita dos
 * 11 meses anteriores); as demais regras ignoram. */
export function custoDaRegra(
  regra: Regra,
  mes: string,
  d: Direcionadores,
  fatorR?: { receita12: number; folhaOutras12: number },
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
      const cap = p.capacidade && p.capacidade > 0 ? p.capacidade : 1;
      const pessoas = Math.max(p.minimo ?? 0, base > 0 ? Math.ceil(base / cap - 1e-9) : 0);
      v = pessoas * (p.custo_por_pessoa ?? 0);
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
  return v * fatorReajuste(regra, mes);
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

export function simularPlano(premissasEntrada: Partial<Premissas>, todasRegras: Regra[]): ResultadoPlano {
  const p = normalizarPremissas(premissasEntrada);
  const n = Math.max(1, Math.min(120, p.horizonte_meses));
  const portesInfo = new Map(
    p.portes.map((po) => {
      const horas = horasDoPorte(po, p.horas);
      return [po.id, { porte: po, horas, duracao: Math.max(1, Math.ceil(horas / Math.max(1, p.horas.horas_mes) - 1e-9)) }];
    }),
  );

  const regras = todasRegras
    .filter((r) => r.ativo && r.grupo !== "programa")
    .filter((r) => r.grupo === "estrutura" || p.incluir_evolucao)
    .filter((r) => !p.regras_desligadas.includes(r.id));

  // Coortes: testes (gratuitos ou com desconto) e vendas.
  const coortes: Coorte[] = [];
  for (const t of p.testes) {
    const i = mesIndex(p.inicio, t.mes);
    if (i >= 0 && i < n && t.quantidade > 0) coortes.push({ porte: t.porte, quantidade: t.quantidade, inicio: i, teste: true });
  }
  const vendasPorMes: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = vendasDoMes(p, i);
    let tot = 0;
    for (const [porte, q] of Object.entries(v)) {
      if (q > 0) {
        coortes.push({ porte, quantidade: q, inicio: i, teste: false });
        tot += q;
      }
    }
    vendasPorMes.push(tot);
  }

  const aportesPorMes = new Array(n).fill(0);
  for (const prog of p.programas ?? []) {
    for (const parc of prog.parcelas ?? []) {
      const i = mesIndex(p.inicio, parc.mes);
      if (i >= 0 && i < n) aportesPorMes[i] += parc.valor || 0;
    }
  }
  let caixaSemProgramas = p.caixa_inicial;

  const meses: MesPlano[] = [];
  const historico: { receita: number; folhaOutras: number; folhaFatorR: number }[] = [];
  let caixa = p.caixa_inicial;

  for (let i = 0; i < n; i++) {
    const mes = mesDoIndex(p.inicio, i);
    const reaj = Math.pow(1 + (p.reajuste_anual_pct || 0), Math.floor(i / 12));
    let clientesTeste = 0;
    let clientesImplantacao = 0;
    let clientesAtivos = 0;
    let saidas = 0;
    let horas = 0;
    let receitaConsultoria = 0;
    let receitaMensalidade = 0;
    let vendasNovas = 0;

    for (const c of coortes) {
      const info = portesInfo.get(c.porte);
      if (!info) continue;
      const k = i - c.inicio; // meses desde a venda
      if (k < 0) continue;
      if (k === 0 && !c.teste) vendasNovas += c.quantidade;

      // Implantação: testes duram meses_teste; vendas duram horas/horas_mes.
      const duracao = c.teste ? Math.max(1, p.meses_teste) : info.duracao;
      if (k < duracao) {
        const horasMes = c.teste ? info.horas / duracao : Math.min(p.horas.horas_mes, info.horas - k * p.horas.horas_mes);
        horas += horasMes * c.quantidade;
        const valorHora = p.valor_hora_consultoria * reaj;
        const pagante = c.teste ? p.testes_pagam_consultoria_pct : 1;
        receitaConsultoria += horasMes * valorHora * pagante * c.quantidade;
        if (c.teste) clientesTeste += c.quantidade;
        else clientesImplantacao += c.quantidade;
        continue;
      }

      // Mensalidade a partir do mês seguinte ao fim da implantação; testes convertem.
      const qtdBase = c.teste ? c.quantidade * p.conversao_testes_pct : c.quantidade;
      const mesesDeContrato = k - duracao;
      const renovacoes = Math.floor(mesesDeContrato / 12);
      const ativos = qtdBase * Math.pow(p.renovacao_anual_pct, renovacoes);
      if (renovacoes > 0 && mesesDeContrato % 12 === 0) {
        saidas += qtdBase * Math.pow(p.renovacao_anual_pct, renovacoes - 1) - ativos;
      }
      clientesAtivos += ativos;
      receitaMensalidade += ativos * info.porte.mensalidade * reaj;
    }

    const receita = receitaConsultoria + receitaMensalidade;
    const d: Direcionadores = {
      receita,
      receita_consultoria: receitaConsultoria,
      receita_mensalidade: receitaMensalidade,
      clientes_ativos: clientesAtivos,
      clientes_novos: vendasNovas,
      clientes_implantacao: clientesImplantacao + clientesTeste,
      horas_consultoria: horas,
      notas_fiscais: clientesAtivos + clientesImplantacao,
    };

    // Primeiro as regras que não são pró-labore pelo Fator R (a folha delas entra no cálculo).
    const porRegra: Record<string, number> = {};
    const custos: Record<LinhaDre, number> = { csp: 0, sm: 0, pd: 0, ga: 0, marca: 0, outros: 0 };
    let folhaOutras = 0;
    for (const r of regras) {
      if (r.comportamento === "fator_r") continue;
      const v = custoDaRegra(r, mes, d);
      porRegra[r.id] = v;
      custos[linhaDreDoCodigo(r.codigo)] += v;
      if (r.e_folha) folhaOutras += v;
    }
    const ult = historico.slice(-11);
    const receita12 = ult.reduce((s, h) => s + h.receita, 0);
    const folhaOutras12 = ult.reduce((s, h) => s + h.folhaOutras + h.folhaFatorR, 0) + folhaOutras;
    let folhaFatorR = 0;
    for (const r of regras) {
      if (r.comportamento !== "fator_r") continue;
      const v = custoDaRegra(r, mes, d, { receita12, folhaOutras12 });
      porRegra[r.id] = v;
      custos[linhaDreDoCodigo(r.codigo)] += v;
      folhaFatorR += v;
    }
    historico.push({ receita, folhaOutras, folhaFatorR });

    // Imposto
    let aliquota = p.imposto.aliquota;
    let impostos = receita * aliquota;
    if (p.imposto.modo === "simples") {
      const h12 = historico.slice(-12);
      const rbt12 = h12.reduce((s, h) => s + h.receita, 0);
      const folha12 = h12.reduce((s, h) => s + h.folhaOutras + h.folhaFatorR, 0);
      const fatorR = rbt12 > 0 ? folha12 / rbt12 : 0;
      const simples = calcularImpostoSimples(receita, rbt12, fatorR);
      aliquota = simples.aliquotaEfetiva;
      impostos = simples.impostoMensal;
    }

    const custoTotal = Object.values(custos).reduce((s, x) => s + x, 0);
    const resultado = receita - impostos - custoTotal;
    const aportes = aportesPorMes[i];
    caixaSemProgramas += resultado;
    caixa += resultado + aportes;

    meses.push({
      mes,
      fase: faseNoMes(p.fases, p.inicio, i)?.nome ?? null,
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
    });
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
  margemBrutaPct: number | null; // (receita − impostos − CSP) / receita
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
};

export function calcularIndicadores(r: ResultadoPlano, p: Premissas): Indicadores {
  const m = r.meses;
  const ultimo = m[m.length - 1];
  const receitaTotal = r.receitaTotal;
  const impostos = m.reduce((s, x) => s + x.impostos, 0);
  const csp = m.reduce((s, x) => s + x.custos.csp, 0);
  const sm = m.reduce((s, x) => s + x.custos.sm, 0);
  const vendasTotal = m.reduce((s, x) => s + x.vendasNovas, 0);
  const margemBrutaPct = receitaTotal > 0 ? (receitaTotal - impostos - csp) / receitaTotal : null;
  const ticket = ultimo && ultimo.clientesAtivos > 0 ? ultimo.receitaMensalidade / ultimo.clientesAtivos : r.ticketMedioMensalidade;
  const churnMensal = 1 - Math.pow(Math.max(0, Math.min(1, p.renovacao_anual_pct)), 1 / 12);
  const vidaMediaMeses = churnMensal > 0 ? Math.min(120, 1 / churnMensal) : 120;
  const consultoriaMedia = r.porte.length ? r.porte.reduce((s, x) => s + x.consultoria, 0) / r.porte.length : 0;
  const ltv = ticket != null && margemBrutaPct != null ? (ticket * vidaMediaMeses + consultoriaMedia) * margemBrutaPct : null;
  const cac = vendasTotal > 0 ? sm / vendasTotal : null;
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
  };
}

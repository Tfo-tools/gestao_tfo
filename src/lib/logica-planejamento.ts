/** Lógica de planejamento (versão 2, aprovada pela Vanessa em 22/12/2026).
 *
 * Cada linha do DRE cresce de um jeito:
 *  - alavanca: mídia e vendas puxam clientes. O investimento leva a empresa para uma curva de crescimento
 *    mais alta; a curva diz quantas vendas faltam e quanto de mídia elas custam; o dinheiro limita a curva;
 *  - proporcional: a entrega acompanha as vendas (terceirizada; vira CLT quando fica mais barato);
 *  - degraus: administrativo e agência sobem quando a empresa passa da faixa que a estrutura comporta;
 *  - percentual por faixa: P&D acompanha a receita do próprio mês, com um piso;
 *  - calculado no fim: a folha contratada entra no Fator R e o pró-labore completa só o que faltar.
 *
 * A versão 1 (lógica anterior) continua disponível por plano em `premissas.logica.versao`. */
import type { Faixa, FaixaPct, MesPlano, Regra } from "@/lib/plano-mestre";

export type LogicaPlanejamento = {
  versao: 1 | 2;
  /** Quais vendas o BDR trabalha: só as das sócias (os licenciados já ganham comissão) ou todas. */
  bdr_vendas: "socias" | "todas";
  /** Troca o terceirizado por CLT quando o CLT fica mais barato e assim continua. */
  internalizar: boolean;
  /** Custos CLT com encargos e produtividade (tabela de custo por hora da TFO; valores de jan/2027). */
  pessoas: {
    bdr_clt: number; // R$ por mês
    bdr_comissao: number; // R$ por venda
    entrega_clt: number; // R$ por mês (implantação + CS)
    horas_implantacao: number; // por cliente novo
    horas_cliente_ano: number; // acompanhamento por cliente ativo
    horas_produtivas: number; // por pessoa/mês
  };
  /** P&D depois do lançamento: % da receita líquida do ano anterior, por faixa, com piso mensal. */
  pd: { faixas: FaixaPct[]; piso_mes: number };
};

/** Como o investimento vira gasto e venda, na ordem da decisão:
 * 1. quanto vai para marketing e vendas; 2. até onde isso leva na curva de crescimento; 3. o que sobra
 * para P&D e reserva. A verba paga a mídia primeiro; quando acaba, o faturamento assume no mesmo nível.
 * Valor e meses das parcelas vêm dos programas do plano: mudou a parcela, o plano recalcula. */
export type InvestimentoPlano = {
  comercial_pct: number; // 1º: parte que vira mídia, a partir da 1ª parcela
  custo_por_venda: number; // 2º: R$ de mídia para cada venda nova
  ciclo_meses: number; // meses entre o gasto e a venda
  midia_receita_pct: number; // até quanto do faturamento pode ir para mídia quando a verba não cobre a curva
  curva: number[]; // crescimento ao mês da carteira por fase, com investimento
  produto_pct: number; // 3º: parte que ajuda a pagar o P&D; o resto é reserva de caixa
  meses: number; // ritmo: a verba é gasta em, no mínimo, este número de meses
  atraso_meses: number; // 0 = a mídia começa no mês da 1ª parcela
  /** O crescimento digitado no plano era estimativa antiga do programa e não vale mais. */
  ignora_crescimento_digitado?: boolean;
};

export const LOGICA_PADRAO: LogicaPlanejamento = {
  versao: 2,
  bdr_vendas: "socias",
  internalizar: true,
  pessoas: { bdr_clt: 4800, bdr_comissao: 532, entrega_clt: 11000, horas_implantacao: 25, horas_cliente_ano: 8, horas_produtivas: 160 },
  pd: {
    faixas: [
      { ate: 1_000_000, pct: 0.1 },
      { ate: 2_000_000, pct: 0.11 },
      { ate: 4_000_000, pct: 0.12 },
      { ate: 999_999_999_999, pct: 0.13 },
    ],
    piso_mes: 5500,
  },
};

/** Custo de mídia por venda: hipótese de planejamento. Trocar pelo custo real quando houver. */
export const CUSTO_POR_VENDA_HIPOTESE = 9300;

export const INVESTIMENTO_PADRAO: InvestimentoPlano = {
  comercial_pct: 0.75,
  curva: [0.2, 0.16, 0.11, 0.06], // médio para alto da matriz brasileira; a 1ª fase no alto

  produto_pct: 0.15,
  meses: 10,
  atraso_meses: 0,
  custo_por_venda: CUSTO_POR_VENDA_HIPOTESE,
  ciclo_meses: 2,
  midia_receita_pct: 0.19,
};

/** A mesma regra para todo programa de investimento (mútuo, participação ou outro). */
export function investimentoPadrao(): InvestimentoPlano {
  return structuredClone(INVESTIMENTO_PADRAO);
}

export function normalizarLogica(l: Partial<LogicaPlanejamento> | null | undefined): LogicaPlanejamento {
  const b = structuredClone(LOGICA_PADRAO);
  if (!l) return b;
  return { ...b, ...l, pessoas: { ...b.pessoas, ...(l.pessoas ?? {}) }, pd: { ...b.pd, ...(l.pd ?? {}) } };
}

// ---------------------------------------------------------------------------------------------
// Papéis das linhas de custo cadastradas
// ---------------------------------------------------------------------------------------------

export type PapelRegra = "bdr" | "implantacao" | "cs" | "pd_percentual" | "midia_excedente" | null;

/** Reconhece, pelo tipo e pela conta (não pelo nome), as linhas que a lógica trata de modo próprio. */
export function papelDaRegra(r: Regra): PapelRegra {
  const p = r.parametros ?? {};
  if (r.comportamento === "capacidade" && r.codigo === "2.1.4" && p.base === "clientes_novos") return "bdr";
  if (r.comportamento === "unitario" && r.codigo === "1.1.6" && p.base === "clientes_novos") return "implantacao";
  if (r.comportamento === "unitario" && r.codigo === "1.1.3" && p.base === "clientes_ativos") return "cs";
  if (r.comportamento === "percentual" && r.grupo === "evolucao" && (r.codigo ?? "").startsWith("2.2") && p.base === "receita_liquida") return "pd_percentual";
  if (r.comportamento === "piso_percentual" && r.codigo === "2.1.1" && p.excedente) return "midia_excedente";
  return null;
}

const SEM_LIMITE = 100_000_000_000;

/** Degraus sem fim: uma escala crescente que parava na última faixa ("daí para cima, o mesmo valor")
 * continua subindo. Cada degrau novo exige o dobro do tamanho e custa o mesmo salto do anterior. */
export function continuarDegraus(r: Regra): Regra {
  if (r.comportamento !== "escala" || r.parametros?.depois) return r;
  const faixas = [...(r.parametros?.faixas ?? [])].sort((a: Faixa, b: Faixa) => a.ate - b.ate);
  const ultima = faixas[faixas.length - 1];
  const anterior = faixas[faixas.length - 2];
  if (!ultima || !anterior || ultima.ate < SEM_LIMITE || ultima.valor <= anterior.valor) return r;
  const limite = anterior.ate * 2;
  return {
    ...r,
    parametros: {
      ...r.parametros,
      faixas: [...faixas.slice(0, -1), { ate: limite, valor: ultima.valor }],
      depois: { largura: limite, incremento: ultima.valor - anterior.valor, fator: 2 },
    },
  };
}

/** P&D do mês depois do lançamento: % da receita líquida do próprio mês, pela faixa de tamanho dos
 * últimos 12 meses, com piso. */
export function pdDoMes(receitaLiquidaMes: number, receitaLiquida12: number, l: LogicaPlanejamento, reajuste: number): number {
  const faixas = [...l.pd.faixas].sort((a, b) => a.ate - b.ate);
  const f = faixas.find((x) => receitaLiquida12 <= x.ate) ?? faixas[faixas.length - 1];
  return Math.max(l.pd.piso_mes * reajuste, (f?.pct ?? 0) * Math.max(0, receitaLiquidaMes));
}

// ---------------------------------------------------------------------------------------------
// Terceirizado × CLT
// ---------------------------------------------------------------------------------------------

/** Custo CLT de cada mês; null = terceirizado (vale a linha cadastrada). */
export type DecisaoPessoas = { bdr: (number | null)[]; entrega: (number | null)[]; bdrDesde: string | null; entregaDesde: string | null };

/** Passa a CLT no 1º mês em que ele sai mais barato na média dos últimos 3 meses e também na soma dos
 * próximos 12; depois disso, permanece CLT. */
export function mesDaInternalizacao(terceirizado: number[], clt: number[]): number | null {
  const n = terceirizado.length;
  const soma = (v: number[], a: number, b: number) => v.slice(a, b).reduce((s, x) => s + x, 0);
  for (let i = 3; i < n; i++) {
    const fim = Math.min(n, i + 12);
    if (fim - i < 6) return null; // pouco horizonte para decidir uma contratação
    if (soma(clt, i - 3, i) < soma(terceirizado, i - 3, i) && soma(clt, i, fim) < soma(terceirizado, i, fim)) return i;
  }
  return null;
}

export function decidirPessoas(meses: MesPlano[], regras: Regra[], l: LogicaPlanejamento, reajuste: (mes: string) => number): DecisaoPessoas {
  const nenhum = meses.map(() => null);
  const saida: DecisaoPessoas = { bdr: nenhum, entrega: nenhum, bdrDesde: null, entregaDesde: null };
  if (!l.internalizar) return saida;
  const q = l.pessoas;
  const custoDe = (papeis: PapelRegra[]) => {
    const ids = regras.filter((r) => papeis.includes(papelDaRegra(r))).map((r) => r.id);
    return ids.length ? meses.map((m) => ids.reduce((s, id) => s + (m.porRegra[id] ?? 0), 0)) : null;
  };
  const aplicar = (terceirizado: number[] | null, clt: number[]) => {
    const i0 = terceirizado ? mesDaInternalizacao(terceirizado, clt) : null;
    return { valores: clt.map((v, i) => (i0 !== null && i >= i0 ? v : null)), desde: i0 === null ? null : meses[i0].mes };
  };

  const regraBdr = regras.find((r) => papelDaRegra(r) === "bdr");
  if (regraBdr) {
    const cap = regraBdr.parametros.capacidade || 1;
    const franquia = regraBdr.parametros.franquia ?? 0;
    const clt = meses.map((m) => {
      const vendas = Math.max(0, (l.bdr_vendas === "socias" ? m.vendasConsultoria : m.vendasNovas) - franquia);
      return (Math.max(1, Math.ceil(vendas / cap - 1e-9)) * q.bdr_clt + vendas * q.bdr_comissao) * reajuste(m.mes);
    });
    const d = aplicar(custoDe(["bdr"]), clt);
    saida.bdr = d.valores;
    saida.bdrDesde = d.desde;
  }
  const cltEntrega = meses.map((m) => {
    const horas = q.horas_implantacao * m.vendasNovas + (q.horas_cliente_ano / 12) * m.clientesAtivos;
    return Math.max(1, Math.ceil(horas / q.horas_produtivas - 1e-9)) * q.entrega_clt * reajuste(m.mes);
  });
  const e = aplicar(custoDe(["implantacao", "cs"]), cltEntrega);
  saida.entrega = e.valores;
  saida.entregaDesde = e.desde;
  return saida;
}

// ---------------------------------------------------------------------------------------------
// Prova: plano com investimento × plano base
// ---------------------------------------------------------------------------------------------

/** Matriz de crescimento ao mês por fase (guias brasileiros de startups, aceita pelas sócias em 10/12/2026):
 * abaixo do 1º número é baixo; até o 2º, médio; acima, alto. */
export const FAIXAS_CRESCIMENTO: [number, number][] = [
  [0.05, 0.1],
  [0.1, 0.2],
  [0.05, 0.15],
  [0.03, 0.08],
];

/** Até onde o dinheiro leva na curva: em cada ano, quanto a carteira cresce ao mês com investimento, sem
 * ele e quanto a curva pede; e quanto da mídia da curva foi de fato paga. */
export type AlcanceDaCurva = { ano: string; pedida: number; alcancada: number; semInvestimento: number; coberta: number; programa: number; empresa: number };

export function alcanceDaCurva(invest: MesPlano[], base: MesPlano[]): AlcanceDaCurva[] {
  const i0 = invest.findIndex((m) => m.midiaDaCurva > 0);
  if (i0 < 0) return [];
  const programaDe = (m: MesPlano) => m.porRegra.__midia_investimento ?? 0;
  const empresaDe = (m: MesPlano) => m.porRegra.__midia_empresa ?? 0;
  return [...new Set(invest.slice(i0).map((m) => m.mes.slice(0, 4)))].map((ano) => {
    const idx = invest.map((_, i) => i).filter((i) => i >= i0 && invest[i].mes.startsWith(ano));
    const soma = (f: (m: MesPlano) => number) => idx.reduce((s, i) => s + f(invest[i]), 0);
    const ritmo = (ms: MesPlano[]) => {
      const antes = ms[idx[0] - 1]?.carteira ?? 0;
      const depois = ms[idx[idx.length - 1]]?.carteira ?? 0;
      return antes > 0 ? Math.pow(depois / antes, 1 / idx.length) - 1 : 0;
    };
    const conta = soma((m) => m.midiaDaCurva);
    const programa = soma(programaDe);
    const empresa = soma(empresaDe);
    return {
      ano,
      pedida: soma((m) => m.crescimentoAlvo) / idx.length,
      alcancada: ritmo(invest),
      semInvestimento: ritmo(base),
      coberta: conta > 0 ? (programa + empresa) / conta : 1,
      programa,
      empresa,
    };
  });
}

export type ProvaInvestimento = {
  anos: { ano: string; base: number; investimento: number; receitaBase: number; receitaInvestimento: number }[];
  acumulado: number; // EBITDA a mais (ou a menos) no fim do 3º ano
  superaNoMes: string | null; // a partir daqui, todo mês fica acima do base
  recuperaNoMes: string | null; // a partir daqui, o acumulado fica acima do base
  vendasAMais: number;
  receitaAMais: number;
  midia: number;
  passa: boolean; // supera o base no 3º ano e no acumulado até lá
};

export function compararComBase(invest: MesPlano[], base: MesPlano[]): ProvaInvestimento {
  const n = Math.min(invest.length, base.length);
  const anosLista = [...new Set(base.slice(0, n).map((m) => m.mes.slice(0, 4)))];
  const soma = (ms: MesPlano[], ano: string, f: (m: MesPlano) => number) => ms.slice(0, n).filter((m) => m.mes.startsWith(ano)).reduce((s, m) => s + f(m), 0);
  const anos = anosLista.map((ano) => ({
    ano,
    base: soma(base, ano, (m) => m.resultado),
    investimento: soma(invest, ano, (m) => m.resultado),
    receitaBase: soma(base, ano, (m) => m.receita),
    receitaInvestimento: soma(invest, ano, (m) => m.receita),
  }));
  let ac = 0;
  const acumulados: number[] = [];
  for (let i = 0; i < n; i++) acumulados.push((ac += invest[i].resultado - base[i].resultado));
  const aPartir = (ok: (i: number) => boolean) => {
    let mes: string | null = null;
    for (let i = n - 1; i >= 0 && ok(i); i--) mes = invest[i].mes;
    return mes;
  };
  const fim3 = Math.min(n, 36) - 1;
  const ano3 = anos[Math.min(2, anos.length - 1)];
  const total = (ms: MesPlano[], f: (m: MesPlano) => number) => ms.slice(0, n).reduce((s, m) => s + f(m), 0);
  return {
    anos,
    acumulado: acumulados[fim3] ?? 0,
    superaNoMes: aPartir((i) => invest[i].resultado >= base[i].resultado - 1),
    recuperaNoMes: aPartir((i) => acumulados[i] >= -1),
    vendasAMais: total(invest, (m) => m.vendasNovas) - total(base, (m) => m.vendasNovas),
    receitaAMais: total(invest, (m) => m.receita) - total(base, (m) => m.receita),
    midia: total(invest, (m) => (m.porRegra.__midia_investimento ?? 0) + (m.porRegra.__midia_empresa ?? 0)),
    passa: !!ano3 && ano3.investimento >= ano3.base && (acumulados[fim3] ?? 0) >= 0,
  };
}

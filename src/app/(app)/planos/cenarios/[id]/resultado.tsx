"use client";

import { Fragment, useState } from "react";
import { type MesPlano, type ResultadoPlano } from "@/lib/plano-mestre";
import { brl, num, pct } from "../../formato";
import { CabecalhoGrade, montarColunas, somaCol, ultimoCol, type Coluna, type Visao } from "../../grade";

type Linha = {
  rotulo: string;
  valor: (c: Coluna) => string;
  tipo?: "total" | "subtotal" | "recuo" | "programa" | "apoio";
  /** Linha de programa cujo dinheiro sai da TFO (contrapartida), não do programa. */
  pagoPelaTfo?: boolean;
  separador?: boolean;
  filhos?: Linha[];
};

const REGIME = { fixo: "alíquota fixa", simples_iii: "Simples – Anexo III", simples_v: "Simples – Anexo V", presumido: "Lucro presumido" } as const;

function nomesDe(meses: MesPlano[], campo: "custosProgramasPor" | "contrapartidaPor" | "aportesPor"): string[] {
  const s = new Set<string>();
  for (const m of meses) for (const [k, v] of Object.entries(m[campo])) if (v) s.add(k);
  return [...s];
}

/** Resultado em formato de DRE até o EBITDA, depois os aportes e o caixa. As linhas de apoio
 * (vendas, carteira, MRR, Fator R) só aparecem quando pedidas. */
export function TabelaEbitda({ meses, visao, apoio }: { meses: MesPlano[]; visao: Visao; apoio: boolean }) {
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const colunas = montarColunas(meses, visao);
  const s = (f: (m: MesPlano) => number) => (c: Coluna) => brl(somaCol(c, f));
  const neg = (f: (m: MesPlano) => number) => (c: Coluna) => brl(-somaCol(c, f));
  const liq = (m: MesPlano) => m.receita - m.impostos;
  const bruto = (m: MesPlano) => liq(m) - m.custos.csp;
  const ebitda = (m: MesPlano) => m.resultado;
  const programasCusto = [...new Set([...nomesDe(meses, "custosProgramasPor"), ...nomesDe(meses, "contrapartidaPor")])];
  const programasAporte = nomesDe(meses, "aportesPor");
  const margem = (num_: (m: MesPlano) => number) => (c: Coluna) => {
    const l = somaCol(c, liq);
    return l > 0 ? pct(somaCol(c, num_) / l) : "—";
  };

  const linhas: Linha[] = [
    {
      rotulo: "Receita bruta",
      valor: s((m) => m.receita),
      tipo: "subtotal",
      filhos: [
        { rotulo: "Consultoria", valor: s((m) => m.receitaConsultoria) },
        { rotulo: "Implantação (assinatura direta / clientes dos consultores)", valor: s((m) => m.receitaImplantacao) },
        { rotulo: "Mensalidades", valor: s((m) => m.receitaMensalidade) },
        { rotulo: "Royalties dos consultores (10% da consultoria deles)", valor: s((m) => m.receitaRoyalties) },
        { rotulo: "Taxas de franquia dos consultores", valor: s((m) => m.receitaFranquias) },
      ],
    },
    { rotulo: "(−) Impostos sobre a receita", valor: neg((m) => m.impostos) },
    { rotulo: "Receita líquida", valor: s(liq), tipo: "subtotal", separador: true },
    { rotulo: "(−) Custo do serviço prestado", valor: neg((m) => m.custos.csp) },
    { rotulo: "Lucro bruto", valor: s(bruto), tipo: "subtotal", separador: true },
    { rotulo: "Margem bruta (sobre a receita líquida)", valor: margem(bruto), tipo: "recuo" },
    { rotulo: "(−) Vendas e marketing", valor: neg((m) => m.custos.sm) },
    { rotulo: "(−) Pesquisa e desenvolvimento", valor: neg((m) => m.custos.pd) },
    { rotulo: "(−) Geral e administrativo", valor: neg((m) => m.custos.ga) },
  ];
  if (meses.some((m) => m.custos.marca)) linhas.push({ rotulo: "(−) Marca e lançamento", valor: neg((m) => m.custos.marca) });
  if (meses.some((m) => m.custos.outros)) linhas.push({ rotulo: "(−) Outros", valor: neg((m) => m.custos.outros) });
  for (const nome of programasCusto) {
    linhas.push(
      { rotulo: `(−) ${nome}: despesas pagas pelo programa`, valor: neg((m) => m.custosProgramasPor[nome] ?? 0), tipo: "programa" },
      { rotulo: `(−) ${nome}: contrapartida da TFO`, valor: neg((m) => m.contrapartidaPor[nome] ?? 0), tipo: "programa", pagoPelaTfo: true },
    );
  }
  if (meses.some((m) => m.subvencao))
    linhas.push({ rotulo: "(+) Subvenção que paga essas despesas", valor: s((m) => m.subvencao), tipo: "programa" });
  linhas.push(
    { rotulo: "EBITDA", valor: s(ebitda), tipo: "total", separador: true },
    { rotulo: "Margem EBITDA (sobre a receita líquida)", valor: margem(ebitda), tipo: "recuo" },
    {
      rotulo: "(+) Aportes dos programas",
      valor: s((m) => m.aportes),
      separador: true,
      filhos: programasAporte.map((nome) => ({ rotulo: nome, valor: s((m) => m.aportesPor[nome] ?? 0) })),
    },
  );
  // A subvenção já está no EBITDA e também nos aportes: sai uma vez para o caixa não somar em dobro.
  if (meses.some((m) => m.subvencao))
    linhas.push({ rotulo: "(−) Subvenção já contada no EBITDA", valor: neg((m) => m.subvencao), tipo: "recuo" });
  linhas.push({ rotulo: "Resultado com aportes", valor: s((m) => m.resultado - m.subvencao + m.aportes), tipo: "total" });
  if (meses.some((m) => m.aporteSocias > 0 || m.reservaCaixa > 0)) {
    linhas.push(
      { rotulo: "(+) Aporte das sócias (capital)", valor: s((m) => m.aporteSocias), tipo: "programa", separador: true },
      { rotulo: "Reserva mínima de caixa (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.reservaCaixa)), tipo: "recuo" },
    );
  }
  linhas.push(
    { rotulo: "Caixa acumulado sem programas e sem aportes das sócias (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.caixaSemProgramas)), separador: true },
    { rotulo: "Caixa (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.caixa)), tipo: "subtotal" },
  );

  const apoioLinhas: Linha[] = [
    { rotulo: "Fase", valor: (c) => ultimoCol(c, (m) => m.fase ?? "—") },
    { rotulo: "Vendas novas", valor: (c) => num(somaCol(c, (m) => m.vendasNovas)) },
    { rotulo: "com consultoria", valor: (c) => num(somaCol(c, (m) => m.vendasConsultoria)), tipo: "recuo" },
    { rotulo: "assinatura direta", valor: (c) => num(somaCol(c, (m) => m.vendasDiretas)), tipo: "recuo" },
    { rotulo: "Carteira contratada (fim)", valor: (c) => num(ultimoCol(c, (m) => m.carteira)) },
    { rotulo: "MRR contratado (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.mrrContratado)) },
    {
      rotulo: "Crescimento planejado / efetivo (mês)",
      valor: (c) => {
        const u = c.meses[c.meses.length - 1];
        return `${pct(u.crescimentoAlvo, 1)} / ${u.crescimentoEfetivo == null ? "—" : pct(u.crescimentoEfetivo, 1)}`;
      },
    },
    { rotulo: "Pessoas em vendas (fim)", valor: (c) => num(ultimoCol(c, (m) => m.equipeVendas)) },
    { rotulo: "Clientes em teste (fim)", valor: (c) => num(ultimoCol(c, (m) => m.clientesTeste)) },
    { rotulo: "Clientes em implantação (fim)", valor: (c) => num(ultimoCol(c, (m) => m.clientesImplantacao)) },
    { rotulo: "Clientes pagando mensalidade (fim)", valor: (c) => num(ultimoCol(c, (m) => m.clientesAtivos)) },
    { rotulo: "Horas de consultoria", valor: (c) => num(somaCol(c, (m) => m.horasConsultoria)) },
    { rotulo: "Consultorias em andamento (máximo no período)", valor: (c) => num(Math.max(...c.meses.map((m) => m.consultoriasAndamento))) },
    { rotulo: "Consultorias dos consultores em andamento (máximo)", valor: (c) => num(Math.max(...c.meses.map((m) => m.consultoriasParceiros))) },
    { rotulo: "Consultores licenciados (fim)", valor: (c) => num(ultimoCol(c, (m) => m.consultoresAtivos)) },
    { rotulo: "Consultores que entram", valor: (c) => num(somaCol(c, (m) => m.consultoresNovos)) },
    { rotulo: "Closer contratado (fim)", valor: (c) => (ultimoCol(c, (m) => m.closerAtivo) ? "sim" : "—") },
    { rotulo: "Regime de imposto (fim)", valor: (c) => REGIME[ultimoCol(c, (m) => m.regime)] },
    {
      rotulo: "Fator R (folha ÷ receita, 12 meses)",
      valor: (c) => {
        const v = ultimoCol(c, (m) => m.fatorR);
        return v == null ? "—" : `${pct(v, 0)}${v < 0.28 ? " ⚠" : ""}`;
      },
    },
  ];

  const estilo = (l: Linha) =>
    l.tipo === "total"
      ? "font-semibold text-[12.5px]"
      : l.tipo === "subtotal"
        ? "font-semibold"
        : l.tipo === "recuo"
          ? "text-text-muted"
          : l.tipo === "programa"
            ? "bg-cream/50"
            : "";

  const render = (l: Linha, recuo: number) => {
    const temFilhos = !!l.filhos?.length;
    const aberta = abertas.has(l.rotulo);
    return (
      <Fragment key={l.rotulo}>
        <tr className={`${l.separador ? "border-t border-border" : ""} ${estilo(l)}`}>
          <td className="sticky left-0 z-10 whitespace-nowrap bg-surface py-1.5 pr-4" style={{ paddingLeft: recuo + (l.tipo === "recuo" ? 16 : 0) }}>
            {temFilhos ? (
              <button
                className="text-left"
                onClick={() => {
                  const n = new Set(abertas);
                  if (aberta) n.delete(l.rotulo);
                  else n.add(l.rotulo);
                  setAbertas(n);
                }}
              >
                <span className="mr-1 inline-block w-3 text-text-muted">{aberta ? "▾" : "▸"}</span>
                {l.rotulo}
              </button>
            ) : (
              <>
                {l.rotulo}
                {l.tipo === "programa" && !l.rotulo.includes("sócias") && (
                  <span className="ml-2 rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cream-deep">
                    {l.pagoPelaTfo ? "pago pela TFO" : "pago pelo programa"}
                  </span>
                )}
              </>
            )}
          </td>
          {colunas.map((c) => (
            <td key={c.rotulo} className="whitespace-nowrap px-2 text-right tabular-nums">
              {l.valor(c)}
            </td>
          ))}
        </tr>
        {temFilhos && aberta && l.filhos!.map((f) => render({ ...f, tipo: "recuo" }, recuo + 16))}
      </Fragment>
    );
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <CabecalhoGrade colunas={colunas} visao={visao} />
        <tbody>
          {linhas.map((l) => render(l, 0))}
          {apoio && (
            <>
              <tr>
                <td colSpan={colunas.length + 1} className="sticky left-0 pt-4 pb-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  Linhas de apoio
                </td>
              </tr>
              {apoioLinhas.map((l) => render(l, 0))}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}

type DecisaoR = "anexo_v" | "complementar" | "automatico";
const BOTAO_DECISAO: Record<DecisaoR, string> = {
  automatico: "Automático: o mais barato em cada mês",
  complementar: "Ficar no Anexo III",
  anexo_v: "Ficar no Anexo V",
};

/** Fator R abaixo de 28%: depois da escolha fica uma linha; "Mudar" abre a comparação dos dois anexos. */
export function DecisaoFatorR({
  atual,
  rV,
  rC,
  decisao,
  simples,
  pendente,
  onDecidir,
}: {
  atual: ResultadoPlano;
  rV: ResultadoPlano;
  rC: ResultadoPlano;
  decisao: DecisaoR;
  simples: boolean;
  pendente: boolean;
  onDecidir: (d: DecisaoR) => void;
}) {
  const [aberto, setAberto] = useState(false);
  if (!simples) return null;
  const abaixo = rV.meses.filter((m) => m.regime === "simples_v");
  const proLabore = (ms: MesPlano[]) => ms.reduce((s, m) => s + m.complementoFatorR, 0);
  const imposto = (ms: MesPlano[]) => ms.reduce((s, m) => s + m.impostos, 0);
  const ebitda = (ms: MesPlano[]) => ms.reduce((s, m) => s + m.resultado, 0);
  if (abaixo.length === 0 && proLabore(rC.meses) === 0) return null;

  const anos = [...new Set(rV.meses.map((m) => m.mes.slice(0, 4)))];
  const linha = (rotulo: string, filtro: (m: MesPlano) => boolean) => {
    const c = rC.meses.filter(filtro);
    const v = rV.meses.filter(filtro);
    return { rotulo, iii: imposto(c), v: imposto(v), pl: proLabore(c), eIII: ebitda(c), eV: ebitda(v) };
  };
  const linhas = anos.map((a) => linha(a, (m) => m.mes.startsWith(a)));
  const total = linha("Total", () => true);
  const economia = total.v - total.iii;
  const plAtual = proLabore(atual.meses);
  const mesesNoIII = atual.meses.filter((m) => m.complementoFatorR > 0).length;
  const resumo =
    decisao === "complementar"
      ? `ficar no Anexo III, com ${brl(plAtual)} de pró-labore no período`
      : decisao === "anexo_v"
        ? "ficar no Anexo V, sem pró-labore a mais"
        : mesesNoIII
          ? `automático, no Anexo III em ${mesesNoIII} mês(es), com ${brl(plAtual)} de pró-labore`
          : "automático, no Anexo V, que é o mais barato para a empresa em todo o período";

  if (!aberto)
    return (
      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-cream-deep bg-cream/60 px-5 py-3 text-[12.5px]">
        <b>Fator R:</b>
        <span>{resumo}.</span>
        {pendente && <span className="text-text-muted">Salve o plano para gravar.</span>}
        <button type="button" onClick={() => setAberto(true)} className="ml-auto rounded-md border border-border bg-surface px-3 py-1 text-xs font-medium">
          Mudar
        </button>
      </div>
    );

  const celula = "text-right tabular-nums";
  const barato = total.iii + total.pl <= total.v ? "III" : "V";
  return (
    <section className="mb-5 rounded-xl border border-cream-deep bg-cream/60 p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-heading text-[15px] font-semibold">Fator R: em qual anexo do Simples ficar</h2>
        <button type="button" onClick={() => setAberto(false)} className="text-xs font-medium text-primary-deep">
          Fechar
        </button>
      </div>
      <p className="mt-1 max-w-[860px] text-[12.5px]">
        O Anexo III tem imposto menor, mas exige que a folha seja pelo menos 28% da receita. Para chegar lá, o plano paga pró-labore a mais às
        sócias. Esse valor não é uma retirada combinada: existe só para ficar no Anexo III.
      </p>
      <p className="mt-2 text-[13px] font-medium">
        {barato === "V"
          ? `Para a empresa, o Anexo V sai mais barato: ficar no III economiza ${brl(economia)} de imposto e custa ${brl(total.pl)} de pró-labore.`
          : `Para a empresa, o Anexo III sai mais barato: economiza ${brl(economia)} de imposto e custa ${brl(total.pl)} de pró-labore.`}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full max-w-[980px] text-[12px]">
          <thead>
            <tr className="border-b border-border text-[11px] text-text-muted">
              <th className="py-1.5 text-left">Ano</th>
              <th className="text-right">Imposto no Anexo III</th>
              <th className="text-right">Imposto no Anexo V</th>
              <th className="text-right">Economia de imposto no III</th>
              <th className="text-right">Pró-labore para ficar no III</th>
              <th className="text-right">EBITDA no III</th>
              <th className="text-right">EBITDA no V</th>
            </tr>
          </thead>
          <tbody>
            {[...linhas, total].map((l) => (
              <tr key={l.rotulo} className={l === total ? "font-semibold" : "border-b border-border-soft"}>
                <td className="py-1.5">{l.rotulo}</td>
                <td className={celula}>{brl(l.iii)}</td>
                <td className={celula}>{brl(l.v)}</td>
                <td className={celula}>{brl(l.v - l.iii)}</td>
                <td className={celula}>{brl(l.pl)}</td>
                <td className={celula}>{brl(l.eIII)}</td>
                <td className={celula}>{brl(l.eV)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-text-muted">
        O pró-labore vai para as sócias, com INSS e imposto de renda na pessoa física, que não entram nesta conta. Confirme com o contador.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        {(["complementar", "anexo_v", "automatico"] as DecisaoR[]).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={decisao === d}
            onClick={() => {
              onDecidir(d);
              setAberto(false);
            }}
            className={`rounded-md px-3 py-1.5 ${decisao === d ? "bg-wine-deep text-white" : "border border-border bg-surface"}`}
          >
            {BOTAO_DECISAO[d]}
          </button>
        ))}
      </div>
    </section>
  );
}

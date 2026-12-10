"use client";

import { Fragment, useState } from "react";
import { rotuloMes, type MesPlano, type ResultadoPlano } from "@/lib/plano-mestre";
import { brl, num, pct } from "../../formato";
import { CabecalhoGrade, montarColunas, somaCol, ultimoCol, type Coluna, type Visao } from "../../grade";

type Linha = {
  rotulo: string;
  valor: (c: Coluna) => string;
  tipo?: "total" | "subtotal" | "recuo" | "programa" | "apoio";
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
        { rotulo: "Implementação (assinatura direta)", valor: s((m) => m.receitaImplantacao) },
        { rotulo: "Mensalidades", valor: s((m) => m.receitaMensalidade) },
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
      { rotulo: `(−) ${nome}: contrapartida da TFO`, valor: neg((m) => m.contrapartidaPor[nome] ?? 0), tipo: "programa" },
    );
  }
  linhas.push(
    { rotulo: "EBITDA", valor: s(ebitda), tipo: "total", separador: true },
    { rotulo: "Margem EBITDA (sobre a receita líquida)", valor: margem(ebitda), tipo: "recuo" },
    {
      rotulo: "(+) Aportes dos programas",
      valor: s((m) => m.aportes),
      separador: true,
      filhos: programasAporte.map((nome) => ({ rotulo: nome, valor: s((m) => m.aportesPor[nome] ?? 0) })),
    },
    { rotulo: "Resultado com aportes", valor: s((m) => m.resultado + m.aportes), tipo: "total" },
    { rotulo: "Caixa acumulado sem programas (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.caixaSemProgramas)), separador: true },
    { rotulo: "Caixa acumulado com programas (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.caixa)), tipo: "subtotal" },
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
                {l.tipo === "programa" && <span className="ml-2 rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cream-deep">pago pelo programa</span>}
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

/** Fator R abaixo de 28%: compara aceitar o Anexo V com complementar o pró-labore, ano a ano. */
export function DecisaoFatorR({
  atual,
  alternativo,
  decisao,
  simples,
  pendente,
  onDecidir,
}: {
  atual: ResultadoPlano;
  alternativo: ResultadoPlano;
  decisao: "anexo_v" | "complementar";
  simples: boolean;
  pendente: boolean;
  onDecidir: (d: "anexo_v" | "complementar") => void;
}) {
  if (!simples) return null;
  const rV = decisao === "anexo_v" ? atual : alternativo;
  const rC = decisao === "complementar" ? atual : alternativo;
  const abaixo = rV.meses.filter((m) => m.regime === "simples_v");
  const complementoTotal = rC.meses.reduce((s, m) => s + m.complementoFatorR, 0);
  if (abaixo.length === 0 && complementoTotal === 0) return null;

  const anos = [...new Set(rV.meses.map((m) => m.mes.slice(0, 4)))];
  const doAno = (r: ResultadoPlano, a: string) => r.meses.filter((m) => m.mes.startsWith(a));
  const linhas = anos
    .map((a) => {
      const v = doAno(rV, a);
      const c = doAno(rC, a);
      const impV = v.reduce((s, m) => s + m.impostos, 0);
      const impC = c.reduce((s, m) => s + m.impostos, 0);
      const comp = c.reduce((s, m) => s + m.complementoFatorR, 0);
      return { a, impV, impC, comp, dif: impC + comp - impV };
    })
    .filter((l) => Math.abs(l.impV - l.impC) > 1 || l.comp > 0);
  const totalDif = linhas.reduce((s, l) => s + l.dif, 0);

  return (
    <section className="mb-5 rounded-xl border border-cream-deep bg-cream/60 p-5">
      <h2 className="font-heading text-[15px] font-semibold">Decisão: Fator R</h2>
      <p className="mt-1 text-[12.5px]">
        Sem ajuste, a folha fica abaixo de 28% da receita dos últimos 12 meses em {abaixo.length} mês(es)
        {abaixo[0] ? `, a partir de ${rotuloMes(abaixo[0].mes)}` : ""}, e o serviço vai para o Anexo V do Simples (alíquota maior). Compare
        as duas saídas e escolha:
      </p>
      <table className="mt-3 w-full max-w-[760px] text-[12px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-text-muted">
            <th className="py-1.5 text-left">Ano</th>
            <th className="text-right">Aceitar o Anexo V: impostos</th>
            <th className="text-right">Complementar: impostos</th>
            <th className="text-right">Complementar: pró-labore a mais</th>
            <th className="text-right">Diferença (complementar − aceitar)</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.a} className="border-b border-border-soft">
              <td className="py-1.5">{l.a}</td>
              <td className="text-right tabular-nums">{brl(l.impV)}</td>
              <td className="text-right tabular-nums">{brl(l.impC)}</td>
              <td className="text-right tabular-nums">{brl(l.comp)}</td>
              <td className={`text-right font-medium tabular-nums ${l.dif > 0 ? "text-danger" : "text-success"}`}>{brl(l.dif)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-1.5">Total</td>
            <td colSpan={3} />
            <td className={`text-right tabular-nums ${totalDif > 0 ? "text-danger" : "text-success"}`}>{brl(totalDif)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-text-muted">
        Diferença positiva: complementar custa mais à empresa do que aceitar o Anexo V. O pró-labore a mais vira renda das sócias, com INSS e
        imposto de renda na pessoa física, que não entram nesta conta.
      </p>
      <div className="mt-3 flex gap-2 text-xs">
        <button
          onClick={() => onDecidir("anexo_v")}
          className={`rounded-md px-3 py-1.5 ${decisao === "anexo_v" ? "bg-wine-deep text-white" : "border border-border bg-surface"}`}
        >
          Aceitar o Anexo V
        </button>
        <button
          onClick={() => onDecidir("complementar")}
          className={`rounded-md px-3 py-1.5 ${decisao === "complementar" ? "bg-wine-deep text-white" : "border border-border bg-surface"}`}
        >
          Complementar o pró-labore e manter o Anexo III
        </button>
        <span className="self-center text-text-muted">
          {pendente
            ? "Salve o plano para gravar a decisão."
            : `Decisão gravada: ${decisao === "complementar" ? "complementar o pró-labore e manter o Anexo III" : "aceitar o Anexo V"}. A comparação fica aqui para revisar quando quiser.`}
        </span>
      </div>
    </section>
  );
}

"use client";

import { Fragment, useMemo, useState, useTransition } from "react";
import {
  CONTA_HOSPEDAGEM,
  CONTA_LOCOMOCAO,
  contextoRegras,
  custoDaRegra,
  DIRECIONADORES,
  linhaDreDoCodigo,
  LINHAS_DA_LOGICA,
  regraEntraNoPlano,
  simularPlano,
  type Direcionadores,
  type Premissas,
  type ProgramaExecucao,
} from "@/lib/plano-mestre";
import type { CambioPlano, RegraComDetalhes } from "@/lib/plano-mestre-dados";
import type { ParametrosTributarios } from "@/lib/impostos";
import { sugestaoDaConta } from "@/lib/plano-contas-comportamento";
import { salvarPremissas } from "../actions";
import { EtiquetaOrigem } from "../campos";
import { brl } from "../formato";
import { BotoesVisao, CabecalhoGrade, montarColunas, somaCol, type Visao } from "../grade";
import { FormRegra, resumoRegra, type Conta } from "./form-regra";

const ZERO = Object.fromEntries(DIRECIONADORES.map((d) => [d.value, 0])) as Direcionadores;
const nivel = (codigo: string) => codigo.split(".").length;

type Props = {
  cenarioId: string;
  premissas: Premissas;
  premissasCalculo: Premissas;
  regras: RegraComDetalhes[];
  contas: Conta[];
  tributos: ParametrosTributarios;
  programasAprovados: ProgramaExecucao[];
  cambio: CambioPlano;
};

export function CustosGrade({ cenarioId, premissas, premissasCalculo, regras, contas, tributos, programasAprovados, cambio }: Props) {
  const [visao, setVisao] = useState<Visao>("ano");
  const [desligadas, setDesligadas] = useState<string[]>(premissas.regras_desligadas);
  const [gruposAbertos, setGruposAbertos] = useState<Set<string>>(new Set());
  const [contasAbertas, setContasAbertas] = useState<Set<string>>(new Set());
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();

  const r = useMemo(
    () => simularPlano({ ...premissasCalculo, regras_desligadas: desligadas }, regras, tributos, programasAprovados, cambio),
    [premissasCalculo, desligadas, regras, tributos, programasAprovados, cambio],
  );
  const ctxRegras = useMemo(() => contextoRegras(premissasCalculo, cambio), [premissasCalculo, cambio]);
  const colunas = useMemo(() => montarColunas(r.meses, visao), [r, visao]);

  // Linhas que aparecem: ativas e do tipo que o cenário usa. Desativadas não aparecem.
  const visiveis = regras.filter((x) => x.ativo && regraEntraNoPlano(x, premissas));
  const grupos = contas.filter((c) => nivel(c.codigo) === 2);
  const contasDoGrupo = (g: string) => contas.filter((c) => c.codigo.startsWith(`${g}.`) && nivel(c.codigo) >= 3);
  const regrasDaConta = (codigo: string) => visiveis.filter((x) => x.codigo === codigo);
  // Viagem das feiras: a regra mora em 2.1.8, mas a passagem e a hospedagem aparecem nas contas delas.
  const viagensDaConta = (codigo: string) =>
    codigo === CONTA_LOCOMOCAO || codigo === CONTA_HOSPEDAGEM ? visiveis.filter((x) => x.comportamento === "eventos") : [];
  const complemento = (codigo: string) =>
    codigo === "2.3.1"
      ? (m: (typeof r.meses)[number]) => m.complementoFatorR
      : codigo === "2.1.5.3"
        ? (m: (typeof r.meses)[number]) => m.repasseParceiros + m.comissaoParceiros
        : null;

  // Linhas que a lógica calcula sozinha (CLT quando compensa, mídia e produto do investimento).
  const daLogica = (codigo: string) =>
    Object.entries(LINHAS_DA_LOGICA)
      .filter(([id, l]) => l.codigo === codigo && r.meses.some((m) => (m.porRegra[id] ?? 0) !== 0))
      .map(([id, l]) => ({ id, nome: l.nome, folha: l.folha }));

  const valorRegra = (id: string) => (c: (typeof colunas)[number]) => somaCol(c, (m) => m.porRegra[id] ?? 0);
  const valorConta = (codigo: string) => (c: (typeof colunas)[number]) =>
    regrasDaConta(codigo).reduce((s, x) => s + somaCol(c, (m) => m.porRegra[x.id] ?? 0), 0) +
    viagensDaConta(codigo).reduce((s, x) => s + somaCol(c, (m) => m.porRegra[`${x.id}|${codigo}`] ?? 0), 0) +
    daLogica(codigo).reduce((s, x) => s + somaCol(c, (m) => m.porRegra[x.id] ?? 0), 0) +
    (complemento(codigo) ? somaCol(c, complemento(codigo)!) : 0);
  const valorGrupo = (g: string) => (c: (typeof colunas)[number]) => somaCol(c, (m) => m.custos[linhaDreDoCodigo(`${g}.0`)]);
  const total = (c: (typeof colunas)[number]) => somaCol(c, (m) => m.custoTotal);

  const alternar = (set: Set<string>, setter: (s: Set<string>) => void, k: string) => {
    const n = new Set(set);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    setter(n);
  };

  function ligar(id: string, entra: boolean) {
    const novas = entra ? desligadas.filter((x) => x !== id) : [...desligadas, id];
    setDesligadas(novas);
    iniciar(async () => {
      const res = await salvarPremissas(cenarioId, { ...premissas, regras_desligadas: novas });
      setMsg(res.error ?? "Cenário atualizado.");
    });
  }

  const nCol = colunas.length + 2;
  const celulas = (f: (c: (typeof colunas)[number]) => number, classe = "") =>
    colunas.map((c) => {
      const v = f(c);
      return (
        <td key={c.rotulo} className={`whitespace-nowrap px-2 text-right tabular-nums ${classe}`}>
          {Math.abs(v) < 0.5 ? "—" : brl(v)}
        </td>
      );
    });

  return (
    <div>
      <div className="mb-3 flex items-center gap-4">
        <BotoesVisao visao={visao} onChange={setVisao} />
        <button
          className="text-xs font-medium text-primary-deep"
          onClick={() => {
            const todos = gruposAbertos.size === grupos.length;
            setGruposAbertos(todos ? new Set() : new Set(grupos.map((g) => g.codigo)));
          }}
        >
          {gruposAbertos.size === grupos.length ? "fechar todos" : "abrir todos os grupos"}
        </button>
        {(salvando || msg) && <span className="text-xs text-text-muted">{salvando ? "Salvando…" : msg}</span>}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface p-4">
        <table className="w-full text-[12px]">
          <CabecalhoGrade colunas={colunas} visao={visao} primeira="Plano de contas" extra={1} />
          <tbody>
            {grupos.map((g) => {
              const abertoG = gruposAbertos.has(g.codigo);
              return (
                <Fragment key={g.codigo}>
                  <tr className="cursor-pointer border-t border-border font-semibold hover:bg-cream/40" onClick={() => alternar(gruposAbertos, setGruposAbertos, g.codigo)}>
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-surface py-2 pr-4">
                      <span className="mr-1.5 inline-block w-3 text-text-muted">{abertoG ? "▾" : "▸"}</span>
                      {g.codigo} {tituloGrupo(g.conta)}
                    </td>
                    {celulas(valorGrupo(g.codigo))}
                    <td />
                  </tr>
                  {abertoG &&
                    contasDoGrupo(g.codigo).map((c) => {
                      const itens = regrasDaConta(c.codigo);
                      const abertaC = contasAbertas.has(c.codigo);
                      const comp = complemento(c.codigo);
                      return (
                        <Fragment key={c.codigo}>
                          <tr className="cursor-pointer border-t border-border-soft hover:bg-cream/30" onClick={() => alternar(contasAbertas, setContasAbertas, c.codigo)}>
                            <td className="sticky left-0 z-10 whitespace-nowrap bg-surface py-1.5 pr-4" style={{ paddingLeft: 18 + (nivel(c.codigo) - 3) * 14 }}>
                              <span className="mr-1.5 inline-block w-3 text-text-muted">{abertaC ? "▾" : "▸"}</span>
                              <span className="text-text-muted">{c.codigo}</span> {c.conta}
                              {itens.length === 0 && <span className="ml-2 text-[10.5px] text-text-faint">sem planejamento</span>}
                            </td>
                            {celulas(valorConta(c.codigo))}
                            <td />
                          </tr>
                          {abertaC && (
                            <>
                              {itens.map((x) => {
                                const desl = desligadas.includes(x.id);
                                const abertaR = aberta === x.id;
                                return (
                                  <Fragment key={x.id}>
                                    <tr id={x.id} className={`border-t border-border-soft align-top ${desl ? "text-text-faint" : ""}`}>
                                      <td className="sticky left-0 z-10 bg-surface py-1.5 pr-4" style={{ paddingLeft: 48 + (nivel(c.codigo) - 3) * 14 }}>
                                        <button className="text-left" onClick={() => setAberta(abertaR ? null : x.id)}>
                                          <span className="font-medium">{x.nome}</span>
                                        </button>
                                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-text-muted">
                                          <EtiquetaOrigem origem={x.origem} />
                                          {x.grupo === "evolucao" && <span className="rounded bg-primary-soft px-1.5 py-0.5 font-semibold uppercase text-primary-deep">evolução</span>}
                                          {x.e_folha && <span className="uppercase">folha</span>}
                                          {x.parametros.moeda === "usd" && <span className="rounded bg-bg px-1.5 py-0.5 font-semibold">US$</span>}
                                          {desl && <span className="uppercase">fora deste cenário</span>}
                                        </div>
                                      </td>
                                      {celulas(valorRegra(x.id))}
                                      <td className="whitespace-nowrap pl-3 text-right">
                                        <button onClick={() => setAberta(abertaR ? null : x.id)} className="text-xs font-medium text-primary-deep">
                                          {abertaR ? "fechar" : "abrir"}
                                        </button>
                                      </td>
                                    </tr>
                                    {x.comportamento === "pessoas" &&
                                      (x.parametros.pessoas ?? []).map((pe) => (
                                        <tr key={pe.nome} className="text-text-muted">
                                          <td className="sticky left-0 z-10 bg-surface py-1 pr-4" style={{ paddingLeft: 64 + (nivel(c.codigo) - 3) * 14 }}>
                                            {pe.nome || "—"}
                                          </td>
                                          {celulas((col) =>
                                            desl
                                              ? 0
                                              : col.meses.reduce((s, m) => s + custoDaRegra({ ...x, parametros: { ...x.parametros, pessoas: [pe] } }, m.mes, ZERO, undefined, ctxRegras), 0),
                                          )}
                                          <td />
                                        </tr>
                                      ))}
                                    {abertaR && (
                                      <tr>
                                        <td colSpan={nCol} className="pb-4">
                                          <div className="sticky left-0 max-w-[1100px]">
                                            <div className="mt-2 flex flex-wrap items-center gap-4 text-[12px] text-text-muted">
                                              <span>{resumoRegra(x)}</span>
                                              <label className="flex items-center gap-1.5">
                                                <input type="checkbox" checked={!desl} onChange={(e) => ligar(x.id, e.target.checked)} />
                                                entra neste cenário
                                              </label>
                                            </div>
                                            {x.justificativa && <p className="mt-1 text-[12px]">Justificativa: {x.justificativa}</p>}
                                            <FormRegra regra={x} contas={contas} cartoes={cambio.meios} onFechar={() => setAberta(null)} />
                                          </div>
                                        </td>
                                      </tr>
                                    )}
                                  </Fragment>
                                );
                              })}
                              {viagensDaConta(c.codigo).map((x) => (
                                <tr key={`viagem-${x.id}`} className="border-t border-border-soft text-text-muted">
                                  <td className="sticky left-0 z-10 bg-surface py-1.5 pr-4" style={{ paddingLeft: 48 + (nivel(c.codigo) - 3) * 14 }}>
                                    Viagens das feiras: {x.nome} <span className="text-[10.5px]">(edite na tabela de feiras, em 2.1.8)</span>
                                  </td>
                                  {celulas((col) => somaCol(col, (m) => m.porRegra[`${x.id}|${c.codigo}`] ?? 0))}
                                  <td />
                                </tr>
                              ))}
                              {daLogica(c.codigo).map((x) => (
                                <tr key={x.id} className="border-t border-border-soft text-text-muted">
                                  <td className="sticky left-0 z-10 bg-surface py-1.5 pr-4" style={{ paddingLeft: 48 + (nivel(c.codigo) - 3) * 14 }}>
                                    {x.nome} <span className="text-[10.5px]">(calculado pela lógica do plano{x.folha ? "; conta como folha" : ""})</span>
                                  </td>
                                  {celulas(valorRegra(x.id))}
                                  <td />
                                </tr>
                              ))}
                              {comp && r.meses.some((m) => comp(m) > 0) && (
                                <tr className="border-t border-border-soft text-text-muted">
                                  <td className="sticky left-0 z-10 bg-surface py-1.5 pr-4" style={{ paddingLeft: 48 }}>
                                    {c.codigo === "2.3.1" ? (
                                      <>
                                        Complemento do pró-labore para o Fator R <span className="text-[10.5px]">(decidido no cenário)</span>
                                      </>
                                    ) : (
                                      <>
                                        Comissão escalonada dos consultores e repasse do projeto acompanhado{" "}
                                        <span className="text-[10.5px]">(configurados no canal de consultores, em Vendas)</span>
                                      </>
                                    )}
                                  </td>
                                  {celulas((col) => somaCol(col, comp))}
                                  <td />
                                </tr>
                              )}
                              <tr>
                                <td colSpan={nCol} className="py-1.5">
                                  <div className="sticky left-0" style={{ paddingLeft: 48 + (nivel(c.codigo) - 3) * 14 }}>
                                    {aberta === `nova:${c.id}` ? (
                                      <div className="max-w-[1100px]">
                                        <FormRegra
                                          contas={contas}
                                          contaInicial={c.id}
                                          cartoes={cambio.meios}
                                          comportamentoInicial={sugestaoDaConta(c.codigo)?.comportamento ?? "manual"}
                                          onFechar={() => setAberta(null)}
                                        />
                                      </div>
                                    ) : (
                                      <button className="text-xs font-medium text-primary-deep" onClick={() => setAberta(`nova:${c.id}`)}>
                                        + {itens.length ? "item nesta conta" : "planejar esta conta"}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            </>
                          )}
                        </Fragment>
                      );
                    })}
                </Fragment>
              );
            })}
            <tr className="border-t-2 border-border font-semibold">
              <td className="sticky left-0 z-10 bg-surface py-2 pr-4">Total dos custos</td>
              {celulas(total)}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-text-faint">
        Programas aprovados (Centelha) não aparecem aqui: são aportes com prestação de contas própria e aparecem só no resultado do cenário.
      </p>
    </div>
  );
}

function tituloGrupo(conta: string) {
  return conta.charAt(0) + conta.slice(1).toLowerCase().replace(/\(([^)]+)\)/, (_, s: string) => `(${s.toUpperCase()})`);
}

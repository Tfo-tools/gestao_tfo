"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { LINHAS_DRE, linhaDreDoCodigo, rotuloMes, type MesPlano, type Premissas, type Regra } from "@/lib/plano-mestre";
import { EtiquetaOrigem } from "../../campos";
import { brl } from "../../formato";

/** Custos agrupados por linha do plano de contas: colunas por ano; ao clicar, abre os itens da linha
 * (o que vale hoje e até quando) e os valores mês a mês de todo o horizonte. */
export function TabelaLinhas({
  regras,
  premissas,
  meses,
  onToggle,
}: {
  regras: Regra[];
  premissas: Premissas;
  meses: MesPlano[];
  onToggle: (id: string, on: boolean) => void;
}) {
  const [aberta, setAberta] = useState<string | null>(null);
  const anos = Array.from({ length: Math.ceil(meses.length / 12) }, (_, a) => meses.slice(a * 12, a * 12 + 12));
  const visiveis = regras.filter((r) => r.ativo);

  // Agrupa por conta, na ordem do plano de contas.
  const grupos = new Map<string, { codigo: string; conta: string; regras: Regra[] }>();
  for (const r of visiveis) {
    const chave = r.codigo ?? "sem conta";
    const g = grupos.get(chave) ?? { codigo: r.codigo ?? "—", conta: r.conta ?? "Sem conta", regras: [] };
    g.regras.push(r);
    grupos.set(chave, g);
  }
  const ordenados = [...grupos.values()].sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR", { numeric: true }));

  const entra = (r: Regra) => !premissas.regras_desligadas.includes(r.id) && (r.grupo !== "evolucao" || premissas.incluir_evolucao);
  const somaRegra = (r: Regra, fatia: MesPlano[]) => fatia.reduce((s, m) => s + (m.porRegra[r.id] ?? 0), 0);
  const somaGrupo = (rs: Regra[], fatia: MesPlano[]) => rs.reduce((s, r) => s + somaRegra(r, fatia), 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-text-muted">
            <th className="py-2 text-left">Linha</th>
            {anos.map((f) => (
              <th key={f[0].mes} className="px-2 text-right">
                {f[0].mes.slice(0, 4)}
              </th>
            ))}
            <th className="px-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {LINHAS_DRE.map((dre) => {
            const doDre = ordenados.filter((g) => linhaDreDoCodigo(g.codigo === "—" ? null : g.codigo) === dre.value);
            if (doDre.length === 0) return null;
            return (
              <Fragment key={dre.value}>
                <tr className="border-b border-border bg-bg">
                  <td className="py-1.5 font-semibold">{dre.label}</td>
                  {anos.map((f) => (
                    <td key={f[0].mes} className="px-2 text-right font-semibold tabular-nums">
                      {brl(f.reduce((s, m) => s + m.custos[dre.value], 0))}
                    </td>
                  ))}
                  <td className="px-2 text-right font-semibold tabular-nums">{brl(meses.reduce((s, m) => s + m.custos[dre.value], 0))}</td>
                </tr>
                {doDre.map((g) => {
                  const chave = g.codigo;
                  const aberto = aberta === chave;
                  const lacuna = g.regras.some((r) => r.origem === "lacuna" && entra(r));
                  return (
                    <Fragment key={chave}>
                      <tr className="cursor-pointer border-b border-border-soft hover:bg-bg" onClick={() => setAberta(aberto ? null : chave)}>
                        <td className="py-1.5 pl-3">
                          <span className="mr-1.5 inline-block w-3 text-text-muted">{aberto ? "▾" : "▸"}</span>
                          <span className="text-text-muted">{g.codigo}</span> {g.conta}
                          {lacuna && <span className="ml-2 rounded bg-cream px-1 text-[10px] font-semibold text-cream-deep">LACUNA</span>}
                        </td>
                        {anos.map((f) => (
                          <td key={f[0].mes} className="px-2 text-right tabular-nums">
                            {brl(somaGrupo(g.regras.filter(entra), f))}
                          </td>
                        ))}
                        <td className="px-2 text-right tabular-nums">{brl(somaGrupo(g.regras.filter(entra), meses))}</td>
                      </tr>
                      {aberto && (
                        <tr className="border-b border-border">
                          <td colSpan={anos.length + 2} className="bg-bg px-3 py-3">
                            <DetalheLinha regras={g.regras} meses={meses} entra={entra} onToggle={onToggle} premissas={premissas} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DetalheLinha({
  regras,
  meses,
  entra,
  onToggle,
  premissas,
}: {
  regras: Regra[];
  meses: MesPlano[];
  entra: (r: Regra) => boolean;
  onToggle: (id: string, on: boolean) => void;
  premissas: Premissas;
}) {
  return (
    <div>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">O que compõe esta linha</div>
      <table className="mb-3 w-full text-[12px]">
        <tbody>
          {regras.map((r) => {
            const foraDoGrupo = r.grupo === "evolucao" && !premissas.incluir_evolucao;
            return (
              <tr key={r.id} className={`border-b border-border-soft ${entra(r) ? "" : "text-text-faint"}`}>
                <td className="w-8 py-1">
                  <input
                    type="checkbox"
                    checked={!premissas.regras_desligadas.includes(r.id)}
                    disabled={foraDoGrupo}
                    onChange={(e) => onToggle(r.id, e.target.checked)}
                    title={foraDoGrupo ? "Linha de evolução: ligue 'incluir evolução' para usar" : "Entra neste plano"}
                  />
                </td>
                <td>
                  {r.nome}
                  {r.grupo === "programa" && <span className="ml-2 text-[10px] text-text-muted">pago por programa</span>}
                  {r.grupo === "evolucao" && <span className="ml-2 text-[10px] text-text-muted">evolução</span>}
                </td>
                <td className="whitespace-nowrap text-text-muted">
                  {r.data_inicio ? `de ${rotuloMes(r.data_inicio.slice(0, 7))}` : "desde sempre"}
                  {r.data_fim ? ` até ${rotuloMes(r.data_fim.slice(0, 7))}` : " em diante"}
                </td>
                <td className="w-24">
                  <EtiquetaOrigem origem={r.origem} />
                </td>
                <td className="w-20 text-right">
                  <Link href={`/planos/custos#${r.id}`} className="text-xs font-medium">
                    editar
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">Mês a mês</div>
      <div className="overflow-x-auto">
        <table className="text-[11.5px]">
          <thead>
            <tr className="text-text-muted">
              <th className="sticky left-0 min-w-[220px] bg-bg py-1 pr-3 text-left font-medium">Item</th>
              {meses.map((m) => (
                <th key={m.mes} className="whitespace-nowrap px-2 text-right font-medium">
                  {rotuloMes(m.mes)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {regras.filter(entra).map((r) => (
              <tr key={r.id} className="border-t border-border-soft">
                <td className="sticky left-0 max-w-[260px] truncate bg-bg py-1 pr-3" title={r.nome}>
                  {r.nome}
                </td>
                {meses.map((m) => (
                  <td key={m.mes} className="whitespace-nowrap px-2 text-right tabular-nums">
                    {m.porRegra[r.id] ? brl(m.porRegra[r.id]) : "—"}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-border font-semibold">
              <td className="sticky left-0 bg-bg py-1 pr-3">Total da linha</td>
              {meses.map((m) => {
                const v = regras.filter(entra).reduce((s, r) => s + (m.porRegra[r.id] ?? 0), 0);
                return (
                  <td key={m.mes} className="whitespace-nowrap px-2 text-right tabular-nums">
                    {v ? brl(v) : "—"}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

"use client";

import { rotuloMes, type Premissas, type ResultadoPlano } from "@/lib/plano-mestre";
import { compararComBase } from "@/lib/logica-planejamento";
import { brl, num, pct } from "../../formato";
import { CampoNumero, CampoPct } from "../../campos";

/** Lógica do plano: versão, regras de pessoas, divisão do investimento e a prova contra o plano base. */
export function PainelLogica({
  p,
  resultado,
  base,
  mudar,
}: {
  p: Premissas;
  resultado: ResultadoPlano;
  base: ResultadoPlano | null;
  mudar: (fn: (rascunho: Premissas) => void) => void;
}) {
  const nova = p.logica.versao !== 1;
  const inv = p.investimento;
  const prova = nova && inv && base ? compararComBase(resultado.meses, base.meses) : null;
  const clt = (id: string) => resultado.meses.find((m) => (m.porRegra[id] ?? 0) > 0)?.mes ?? null;
  const entregaClt = clt("__entrega_clt");
  const bdrClt = clt("__bdr_clt");

  return (
    <div className="flex flex-col gap-3 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex items-center gap-2">
          Lógica de cálculo
          <select className="input !py-1.5 w-56" value={p.logica.versao} onChange={(e) => mudar((d) => void (d.logica.versao = Number(e.target.value) === 1 ? 1 : 2))}>
            <option value={2}>Nova (22/12/2026)</option>
            <option value={1}>Anterior</option>
          </select>
        </label>
        {nova && (
          <>
            <label className="flex items-center gap-2">
              O BDR trabalha
              <select
                className="input !py-1.5 w-64"
                value={p.logica.bdr_vendas}
                onChange={(e) => mudar((d) => void (d.logica.bdr_vendas = e.target.value === "todas" ? "todas" : "socias"))}
              >
                <option value="socias">só as vendas das sócias</option>
                <option value="todas">todas, inclusive as dos licenciados</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.logica.internalizar} onChange={(e) => mudar((d) => void (d.logica.internalizar = e.target.checked))} />
              contratar CLT quando ficar mais barato que o terceirizado
            </label>
          </>
        )}
      </div>
      {nova && p.logica.internalizar && (
        <p className="text-[11.5px] text-text-muted">
          Implantação e CS: {entregaClt ? `CLT a partir de ${rotuloMes(entregaClt)}` : "terceirizados em todo o período"}. BDR:{" "}
          {bdrClt ? `CLT a partir de ${rotuloMes(bdrClt)}` : "terceirizado em todo o período"}. O salário CLT conta como folha no Fator R.
        </p>
      )}

      {nova && inv && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-bg/60 p-3">
          <span className="w-full text-[11px] font-semibold text-text-muted">
            O que o investimento compra (o valor e o mês vêm das parcelas do programa, abaixo)
          </span>
          <label className="flex items-center gap-2">
            Mídia
            <CampoPct valor={inv.comercial_pct} onChange={(v) => mudar((d) => void (d.investimento!.comercial_pct = v))} />
          </label>
          <label className="flex items-center gap-2">
            Produto
            <CampoPct valor={inv.produto_pct} onChange={(v) => mudar((d) => void (d.investimento!.produto_pct = v))} />
          </label>
          <span className="text-text-muted">Reserva: {pct(Math.max(0, 1 - inv.comercial_pct - inv.produto_pct), 0)}</span>
          <label className="flex items-center gap-2">
            Gasto em
            <CampoNumero valor={inv.meses} onChange={(v) => mudar((d) => void (d.investimento!.meses = Math.max(1, Math.round(v))))} largura="w-14" sufixo="meses" />
          </label>
          <label className="flex items-center gap-2">
            Mídia começa
            <CampoNumero valor={inv.atraso_meses} onChange={(v) => mudar((d) => void (d.investimento!.atraso_meses = Math.max(0, Math.round(v))))} largura="w-14" sufixo="meses depois da 1ª parcela" />
          </label>
          <label className="flex items-center gap-2 font-medium">
            Mídia por venda nova
            <CampoNumero valor={inv.custo_por_venda} onChange={(v) => mudar((d) => void (d.investimento!.custo_por_venda = Math.max(0, v)))} prefixo="R$" largura="w-24" />
            <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cream-deep">hipótese</span>
          </label>
          <label className="flex items-center gap-2">
            Do gasto à venda
            <CampoNumero valor={inv.ciclo_meses} onChange={(v) => mudar((d) => void (d.investimento!.ciclo_meses = Math.max(1, Math.round(v))))} largura="w-14" sufixo="meses" />
          </label>
          <label className="flex items-center gap-2">
            Volta para mídia
            <CampoPct valor={inv.reinvestimento_pct} onChange={(v) => mudar((d) => void (d.investimento!.reinvestimento_pct = v))} />
            da receita adicional
          </label>
        </div>
      )}

      {prova && (
        <div className={`rounded-lg border p-3 ${prova.passa ? "border-border bg-surface" : "border-cream-deep bg-cream/60"}`}>
          <p className="font-medium">
            {prova.passa
              ? "Este plano supera o plano base: no lucro do 3º ano e na soma dos três anos."
              : "Este plano ainda não supera o plano base em três anos. Reveja o valor, a divisão ou a mídia por venda."}
          </p>
          <table className="mt-2 w-full max-w-[720px] text-[12px]">
            <thead>
              <tr className="border-b border-border text-[11px] text-text-muted">
                <th className="py-1.5 text-left">Ano</th>
                <th className="text-right">EBITDA do base</th>
                <th className="text-right">EBITDA com investimento</th>
                <th className="text-right">Receita do base</th>
                <th className="text-right">Receita com investimento</th>
              </tr>
            </thead>
            <tbody>
              {prova.anos.map((a) => (
                <tr key={a.ano} className="border-b border-border-soft">
                  <td className="py-1.5">{a.ano}</td>
                  <td className="text-right tabular-nums">{brl(a.base)}</td>
                  <td className={`text-right font-medium tabular-nums ${a.investimento >= a.base ? "text-success" : "text-danger"}`}>{brl(a.investimento)}</td>
                  <td className="text-right tabular-nums">{brl(a.receitaBase)}</td>
                  <td className="text-right tabular-nums">{brl(a.receitaInvestimento)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11.5px] text-text-muted">
            {brl(prova.midia)} de mídia trazem {num(prova.vendasAMais)} vendas e {brl(prova.receitaAMais)} de receita a mais no período.{" "}
            {prova.superaNoMes ? `O EBITDA do mês passa o do base em ${rotuloMes(prova.superaNoMes)}` : "O EBITDA do mês não passa o do base"}
            {prova.recuperaNoMes ? ` e o acumulado, em ${rotuloMes(prova.recuperaNoMes)}.` : "; o acumulado não passa no período."}
          </p>
        </div>
      )}
    </div>
  );
}

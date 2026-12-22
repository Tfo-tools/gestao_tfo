"use client";

import { useState } from "react";
import { MATURIDADE_PADRAO, percentualParaMeta, rotuloMes, type Premissas, type ResultadoPlano } from "@/lib/plano-mestre";
import { alcanceDaCurva, compararComBase, FAIXAS_CRESCIMENTO } from "@/lib/logica-planejamento";
import { brl, num, pct } from "../../formato";
import { CampoNumero, CampoPct } from "../../campos";

function Passo({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <span className="inline-flex w-[162px] items-center gap-2 font-medium">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-wine-deep text-[10.5px] font-semibold text-white">{n}</span>
        {titulo}
      </span>
      {children}
    </div>
  );
}

/** Lógica do plano: versão, regras de pessoas, divisão do investimento e a prova contra o plano base. */
export function PainelLogica({
  p,
  resultado,
  base,
  simular,
  mudar,
}: {
  p: Premissas;
  resultado: ResultadoPlano;
  base: ResultadoPlano | null;
  simular: (p: Premissas) => ResultadoPlano;
  mudar: (fn: (rascunho: Premissas) => void) => void;
}) {
  const anos = [...new Set(resultado.meses.map((m) => m.mes.slice(0, 4)))];
  const [anoMeta, setAnoMeta] = useState(anos[Math.min(2, anos.length - 1)] ?? "");
  const [meta, setMeta] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const acharPercentual = () => {
    const receita = (pctMidia: number) =>
      simular({ ...p, investimento: { ...p.investimento!, midia_receita_pct: pctMidia } })
        .meses.filter((m) => m.mes.startsWith(anoMeta))
        .reduce((s, m) => s + m.receita, 0);
    const achado = percentualParaMeta(receita, meta);
    if (achado == null) return setAviso("Nem com 40% do faturamento em mídia a meta fecha.");
    mudar((d) => void (d.investimento!.midia_receita_pct = achado));
    setAviso(`A meta pede ${pct(achado, 1)} do faturamento em mídia. Confira o EBITDA abaixo.`);
  };
  const nova = p.logica.versao !== 1;
  const inv = p.investimento;
  const parcelas = (p.programas ?? []).filter((x) => x.tipo !== "subvencao").flatMap((x) => x.parcelas ?? []).filter((x) => x.valor > 0);
  const temPrograma = parcelas.length > 0;
  const valor = parcelas.reduce((s, x) => s + x.valor, 0);
  const inicio = parcelas.map((x) => x.mes).sort()[0] ?? null;
  const reserva = inv ? Math.max(0, 1 - inv.comercial_pct - inv.produto_pct) : 0;
  const prova = nova && inv && base ? compararComBase(resultado.meses, base.meses) : null;
  const alcance = prova && base ? alcanceDaCurva(resultado.meses, base.meses) : [];
  const fasesCurva = (p.maturidade.ativo ? p.maturidade : MATURIDADE_PADRAO).fases;
  const faixa = (k: number, v: number) => {
    const f = FAIXAS_CRESCIMENTO[k];
    return !f ? "" : v < f[0] ? "baixo" : v <= f[1] ? "médio" : "alto";
  };
  const ultimaVerba = [...resultado.meses].reverse().find((m) => (m.porRegra.__midia_investimento ?? 0) > 0)?.mes ?? null;
  // 1º mês sem dinheiro do programa na mídia e com lucro dali em diante.
  const sozinha = resultado.meses.find((m) => ultimaVerba && resultado.breakEven && m.mes > ultimaVerba && m.mes >= resultado.breakEven)?.mes ?? null;
  const [verMeses, setVerMeses] = useState(false);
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

      {nova && temPrograma && (
        <label className="flex items-center gap-2">
          O crescimento vem
          <select
            className="input !py-1.5 w-72"
            value={p.investimento_modo}
            onChange={(e) => mudar((d) => void (d.investimento_modo = e.target.value === "desligado" ? "desligado" : "automatico"))}
          >
            <option value="automatico">da curva com investimento (regra)</option>
            <option value="desligado">do % digitado por fase</option>
          </select>
        </label>
      )}

      {nova && inv && (
        <div className="flex flex-col gap-2.5 rounded-lg bg-bg/60 p-3">
          <span className="text-[11px] font-semibold text-text-muted">O caminho do investimento, na ordem da decisão</span>
          <Passo n={1} titulo="Entra">
            <b className="tabular-nums">{brl(valor)}</b>
            <span className="text-text-muted">{inicio ? `a partir de ${rotuloMes(inicio)} (pelas parcelas dos programas, abaixo)` : ""}</span>
          </Passo>
          <Passo n={2} titulo="Marketing e vendas">
            <CampoPct valor={inv.comercial_pct} onChange={(v) => mudar((d) => void (d.investimento!.comercial_pct = v))} />
            <b className="tabular-nums">= {brl(valor * inv.comercial_pct)}</b>
            <span className="text-text-muted">gastos em pelo menos</span>
            <CampoNumero valor={inv.meses} onChange={(v) => mudar((d) => void (d.investimento!.meses = Math.max(1, Math.round(v))))} largura="w-14" sufixo="meses, desde a 1ª parcela" />
          </Passo>
          <Passo n={3} titulo="Até onde isso leva">
            <span className="text-text-muted">curva de crescimento ao mês com investimento:</span>
            <span className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 pl-[172px]">
              {fasesCurva.map((f, k) => (
                <span key={f.nome} className="inline-flex items-center gap-1.5">
                  <span className="text-[11.5px] text-text-muted">{f.a_partir_clientes === 0 ? "no começo" : `desde ${f.a_partir_clientes} clientes`}</span>
                  <CampoPct valor={inv.curva[k] ?? 0} onChange={(v) => mudar((d) => void (d.investimento!.curva[k] = v))} />
                  <span className="text-[10.5px] text-text-muted">{faixa(k, inv.curva[k] ?? 0)}</span>
                </span>
              ))}
            </span>
            <span className="text-text-muted">cada venda custa</span>
            <CampoNumero valor={inv.custo_por_venda} onChange={(v) => mudar((d) => void (d.investimento!.custo_por_venda = Math.max(0, v)))} prefixo="R$" largura="w-24" />
            <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cream-deep">hipótese</span>
            <span className="text-text-muted">e sai</span>
            <CampoNumero valor={inv.ciclo_meses} onChange={(v) => mudar((d) => void (d.investimento!.ciclo_meses = Math.max(1, Math.round(v))))} largura="w-14" sufixo="meses depois" />
            {prova && (
              <b className="w-full pl-[172px] tabular-nums">
                = {num(prova.vendasAMais)} vendas e {brl(prova.receitaAMais)} de receita a mais no período, com {brl(prova.midia)} de mídia
              </b>
            )}
          </Passo>
          <Passo n={4} titulo="Depois da verba">
            <span className="text-text-muted">a empresa mantém o nível da mídia e cresce até</span>
            <CampoPct valor={inv.midia_receita_pct} onChange={(v) => mudar((d) => void (d.investimento!.midia_receita_pct = v))} />
            <span className="text-text-muted">do faturamento</span>
            <span className="flex w-full flex-wrap items-center gap-2 pl-[172px] text-[11.5px]">
              Meta de faturamento em
              <select className="input !py-1 w-20" value={anoMeta} onChange={(e) => setAnoMeta(e.target.value)}>
                {anos.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <CampoNumero valor={meta} onChange={setMeta} prefixo="R$" largura="w-28" />
              <button type="button" className="font-medium text-primary-deep disabled:opacity-50" disabled={meta <= 0} onClick={acharPercentual}>
                achar o % necessário
              </button>
              {aviso && <span className="text-text-muted">{aviso}</span>}
            </span>
          </Passo>
          <Passo n={5} titulo="O que sobra: P&D">
            <CampoPct valor={inv.produto_pct} onChange={(v) => mudar((d) => void (d.investimento!.produto_pct = v))} />
            <b className="tabular-nums">= {brl(valor * inv.produto_pct)}</b>
            <span className="text-text-muted">ajudam a pagar o P&amp;D, que segue um % da receita do ano</span>
          </Passo>
          <Passo n={6} titulo="Reserva de caixa">
            <span className="tabular-nums">{pct(reserva, 0)}</span>
            <b className="tabular-nums">= {brl(valor * reserva)}</b>
            {inv.comercial_pct + inv.produto_pct > 1.0001 && <span className="text-danger">As partes passam de 100%.</span>}
          </Passo>
        </div>
      )}

      {alcance.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-3">
          <p className="font-medium">
            {alcance.every((a) => a.coberta >= 0.99)
              ? "O dinheiro paga a curva inteira."
              : "O dinheiro não paga a curva inteira: a tabela mostra até onde ele leva em cada ano."}
          </p>
          <table className="mt-2 w-full max-w-[720px] text-[12px]">
            <thead>
              <tr className="border-b border-border text-[11px] text-text-muted">
                <th className="py-1.5 text-left">Ano</th>
                <th className="text-right">Curva pede (ao mês)</th>
                <th className="text-right">Alcança</th>
                <th className="text-right">Sem investimento</th>
                <th className="text-right">Mídia paga pelo programa</th>
                <th className="text-right">Mídia paga pela empresa</th>
                <th className="text-right">Parte da curva paga</th>
              </tr>
            </thead>
            <tbody>
              {alcance.map((a) => (
                <tr key={a.ano} className="border-b border-border-soft tabular-nums">
                  <td className="py-1.5">{a.ano}</td>
                  <td className="text-right">{pct(a.pedida, 1)}</td>
                  <td className="text-right font-medium">{pct(a.alcancada, 1)}</td>
                  <td className="text-right">{pct(a.semInvestimento, 1)}</td>
                  <td className="text-right">{brl(a.programa)}</td>
                  <td className="text-right">{brl(a.empresa)}</td>
                  <td className="text-right">{pct(a.coberta, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11.5px] text-text-muted">
            {ultimaVerba ? `A verba do programa paga mídia até ${rotuloMes(ultimaVerba)}. ` : ""}
            {sozinha ? `A partir de ${rotuloMes(sozinha)}, a empresa paga toda a mídia e fecha todo mês com lucro.` : "A empresa ainda não fecha todo mês com lucro no período."}{" "}
            <button type="button" className="font-medium text-primary-deep" onClick={() => setVerMeses((v) => !v)}>
              {verMeses ? "esconder mês a mês" : "ver mês a mês"}
            </button>
          </p>
          {verMeses && (
            <div className="mt-2 max-h-80 overflow-auto">
              <table className="w-full max-w-[720px] text-[11.5px] tabular-nums">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-border text-text-muted">
                    <th className="py-1 text-left">Mês</th>
                    <th className="text-right">Clientes</th>
                    <th className="text-right">Receita</th>
                    <th className="text-right">Mídia: programa</th>
                    <th className="text-right">Mídia: empresa</th>
                    <th className="text-right">Lucro sem contar o investimento (EBITDA)</th>
                  </tr>
                </thead>
                <tbody>
                  {resultado.meses.map((m) => (
                    <tr key={m.mes} className="border-b border-border-soft">
                      <td className="py-1">{rotuloMes(m.mes)}</td>
                      <td className="text-right">{num(m.clientesAtivos)}</td>
                      <td className="text-right">{brl(m.receita)}</td>
                      <td className="text-right">{brl(m.porRegra.__midia_investimento ?? 0)}</td>
                      <td className="text-right">{brl(m.porRegra.__midia_empresa ?? 0)}</td>
                      <td className={`text-right font-medium ${m.resultado >= 0 ? "text-success" : "text-danger"}`}>{brl(m.resultado)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
            {prova.superaNoMes ? `O EBITDA do mês passa o do base em ${rotuloMes(prova.superaNoMes)}` : "O EBITDA do mês não passa o do base"}
            {prova.recuperaNoMes ? ` e o acumulado, em ${rotuloMes(prova.recuperaNoMes)}.` : "; o acumulado não passa no período."}
          </p>
        </div>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { FOCUS_07_12_2026, type Indices, type Premissas } from "@/lib/plano-mestre";
import type { CambioPlano } from "@/lib/plano-mestre-dados";
import { buscarFocusAtual } from "../../actions";
import { CampoNumero, CampoPct } from "../../campos";

function dataBr(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}
const pctTxt = (v: number | undefined) => (v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`);
const rsTxt = (v: number | undefined) => (v == null ? "—" : `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);

/** Inflação e câmbio do plano: o Focus fica gravado com a data do boletim e só muda quando a sócia
 * decide atualizar (ex.: não mudar os números entre o envio para o investidor e a apresentação). */
export function PainelIndices({
  p,
  cambio,
  mudar,
}: {
  p: Premissas;
  cambio: CambioPlano;
  mudar: (fn: (d: Premissas) => void) => void;
}) {
  const [novo, setNovo] = useState<{ data_referencia: string; ipca: Record<string, number>; cambio: Record<string, number> } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();
  const ind = p.indices;

  const buscar = () =>
    iniciar(async () => {
      setErro(null);
      const r = await buscarFocusAtual();
      if ("erro" in r) setErro(r.erro);
      else setNovo(r);
    });

  const aplicar = () => {
    if (!novo) return;
    mudar((d) => {
      const base: Indices = d.indices ?? FOCUS_07_12_2026;
      d.indices = {
        ...base,
        data_referencia: novo.data_referencia,
        atualizado_em: new Date().toISOString().slice(0, 10),
        ipca: novo.ipca,
        cambio: Object.keys(novo.cambio).length ? novo.cambio : base.cambio,
      };
    });
    setNovo(null);
  };

  if (!ind) {
    return (
      <div className="text-[12.5px]">
        <p className="text-text-muted">Este cenário ainda usa o reajuste fixo de preços e não reajusta custos.</p>
        <button
          className="mt-2 rounded-md border border-border bg-surface px-3 py-1.5 text-xs"
          onClick={() =>
            mudar((d) => {
              d.indices = { ...FOCUS_07_12_2026, atualizado_em: new Date().toISOString().slice(0, 10) };
              d.reajuste_precos = "ipca";
              d.reajuste_custos_ipca = true;
            })
          }
        >
          Usar o Focus com dados de {dataBr(FOCUS_07_12_2026.data_referencia)} (preços e custos pela inflação)
        </button>
      </div>
    );
  }

  const anos = [...new Set([...Object.keys(ind.ipca), ...Object.keys(ind.cambio), ...Object.keys(novo?.ipca ?? {})])].sort();

  return (
    <div className="text-[12.5px]">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Boletim Focus com dados de <b>{dataBr(ind.data_referencia)}</b>
          {ind.atualizado_em ? ` · aplicado ao plano em ${dataBr(ind.atualizado_em)}` : ""}
        </span>
        <button onClick={buscar} disabled={buscando} className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs">
          {buscando ? "Buscando no Banco Central…" : "Ver o Focus mais recente"}
        </button>
        {erro && <span className="text-xs text-danger">{erro}</span>}
      </div>

      <table className="mt-3 w-full max-w-[720px] text-[12px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-text-muted">
            <th className="py-1.5 text-left">Ano</th>
            <th className="text-right">IPCA no plano</th>
            {novo && <th className="text-right">IPCA em {dataBr(novo.data_referencia)}</th>}
            <th className="text-right">Dólar no plano</th>
            {novo && <th className="text-right">Dólar em {dataBr(novo.data_referencia)}</th>}
          </tr>
        </thead>
        <tbody>
          {anos.map((a) => (
            <tr key={a} className="border-b border-border-soft">
              <td className="py-1.5">{a}</td>
              <td className="text-right tabular-nums">{pctTxt(ind.ipca[a])}</td>
              {novo && <td className="text-right tabular-nums">{pctTxt(novo.ipca[a])}</td>}
              <td className="text-right tabular-nums">{rsTxt(ind.cambio[a])}</td>
              {novo && <td className="text-right tabular-nums">{rsTxt(novo.cambio[a])}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-text-faint">
        Depois do último ano projetado pelo Focus, o plano repete o último valor. Fonte: Banco Central, Expectativas de Mercado (mediana).
      </p>
      {novo && (
        <div className="mt-2 flex gap-2 text-xs">
          <button onClick={aplicar} className="rounded-md bg-wine-deep px-3 py-1.5 text-white">
            Aplicar este Focus ao plano
          </button>
          <button onClick={() => setNovo(null)} className="rounded-md border border-border bg-surface px-3 py-1.5">
            Manter o atual
          </button>
          <span className="self-center text-text-muted">Depois de aplicar, salve o plano.</span>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={p.reajuste_precos === "ipca"}
            onChange={(e) => mudar((d) => void (d.reajuste_precos = e.target.checked ? "ipca" : "fixo"))}
          />
          Preços pelo IPCA (tabela em janeiro; cada contrato no aniversário)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={p.reajuste_custos_ipca} onChange={(e) => mudar((d) => void (d.reajuste_custos_ipca = e.target.checked))} />
          Custos pelo IPCA (no aniversário de cada linha; pró-labore em janeiro)
        </label>
        <label className="flex items-center gap-2">
          IOF compra internacional
          <CampoPct valor={ind.iof_cambio} onChange={(v) => mudar((d) => void (d.indices!.iof_cambio = v))} />
        </label>
      </div>

      <div className="mt-4 rounded-lg bg-bg p-3">
        <div className="text-[12px] font-medium">Spread do cartão nas compras em dólar</div>
        {cambio.meios.length === 0 && cambio.spreadMedio == null ? (
          <p className="mt-1 text-[11.5px] text-text-muted">
            Ainda não há lançamento em dólar com o valor em US$. Enquanto isso, o plano usa{" "}
            <CampoPct valor={ind.spread_padrao} onChange={(v) => mudar((d) => void (d.indices!.spread_padrao = v))} largura="w-16" />.
          </p>
        ) : (
          <ul className="mt-1 text-[11.5px] text-text-muted">
            {cambio.meios.map((m) => (
              <li key={m.id}>
                {m.nome}: {pctTxt(m.spread)} (média de {m.lancamentos} lançamento(s), último em {dataBr(m.ultimo)})
              </li>
            ))}
            {cambio.spreadMedio != null && <li>Média dos últimos lançamentos (vale para linha sem cartão): {pctTxt(cambio.spreadMedio)}</li>}
          </ul>
        )}
        <p className="mt-1 text-[10.5px] text-text-faint">
          Calculado sozinho a cada lançamento em dólar: R$ cobrado sem IOF ÷ (US$ × PTAX do dia da compra) − 1. Trocar de cartão ou pagar à vista
          muda o custo projetado das linhas em dólar.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2">
          Reserva mínima de caixa
          <CampoNumero valor={p.reserva_caixa_meses} onChange={(v) => mudar((d) => void (d.reserva_caixa_meses = Math.max(0, v)))} largura="w-14" sufixo="mês(es) de custo fixo" />
        </label>
        <label className="flex items-center gap-2">
          a partir de
          <input
            type="month"
            className="input !py-1.5 w-[150px]"
            value={p.reserva_caixa_inicio ?? ""}
            onChange={(e) => mudar((d) => void (d.reserva_caixa_inicio = e.target.value || null))}
          />
          <span className="text-[11px] text-text-faint">(vazio = desde o início)</span>
        </label>
      </div>
      <p className="mt-1 text-[11px] text-text-faint">
        Quando o caixa fica abaixo da reserva, o plano lança o que falta como aporte das sócias (capital). Antes do mês de início, a reserva é zero e
        as sócias só cobrem o caixa negativo. Custo fixo: contas classificadas como fixas no
        plano de contas.
      </p>
    </div>
  );
}

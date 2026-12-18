"use client";

import { useEffect, useMemo } from "react";
import { FAIXA_MERCADO, premissaValor, type EstagioValuation, type Premissa } from "@/lib/valuation";
import { calcularVcm } from "@/lib/valuation-metodos";

export type VcmUIEntradas = {
  anoAlvo?: number;
  multMin?: number;
  multMax?: number;
  taxaRetorno?: number;
  aporte?: number | null;
  /** Taxa básica (Selic/CDI) só para a comparação no simulador — não entra no PDF. */
  selicRef?: number;
};

export type ArrAno = { ano: number; arr: number };

function brl(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

/** valor representativo do VC: ponto médio do valor presente (pré-money, ou post se não houver aporte). */
export function valorVcm(
  entradas: VcmUIEntradas,
  premissas: Premissa[],
  estagio: EstagioValuation,
  arrPorAno: ArrAno[],
  anoReferencia: number,
): number | null {
  const d = derivar(entradas, premissas, estagio, arrPorAno, anoReferencia);
  if (!d.res) return null;
  const min = d.res.presentePreMin ?? d.res.presentePostMin;
  const max = d.res.presentePreMax ?? d.res.presentePostMax;
  return (min + max) / 2;
}

function derivar(
  entradas: VcmUIEntradas,
  premissas: Premissa[],
  estagio: EstagioValuation,
  arrPorAno: ArrAno[],
  anoReferencia: number,
) {
  const taxaMin = premissaValor(premissas, "taxa_retorno_alvo", "min", estagio) ?? 0.5;
  const taxaMax = premissaValor(premissas, "taxa_retorno_alvo", "max", estagio) ?? 0.7;
  const multMinPad = premissaValor(premissas, "multiplo_saida", "ev_receita_min") ?? 3;
  const multMaxPad = premissaValor(premissas, "multiplo_saida", "ev_receita_max") ?? 8;

  const anoAlvo = entradas.anoAlvo ?? Math.min(anoReferencia + 3, arrPorAno.at(-1)?.ano ?? anoReferencia + 3);
  const multMin = entradas.multMin ?? multMinPad;
  const multMax = entradas.multMax ?? multMaxPad;
  const taxaRetorno = entradas.taxaRetorno ?? (taxaMin + taxaMax) / 2;
  const aporte = entradas.aporte ?? null;
  const selicRef = entradas.selicRef ?? 0.145;

  const arrHorizonte = arrPorAno.find((a) => a.ano === anoAlvo)?.arr ?? null;
  const anos = anoAlvo - anoReferencia;

  const valido = arrHorizonte != null && anos > 0;
  const res = valido
    ? calcularVcm({ arrHorizonte: arrHorizonte as number, multMin, multMax, anos, taxaRetorno, aporte })
    : null;

  return { taxaMin, taxaMax, multMinPad, multMaxPad, anoAlvo, multMin, multMax, taxaRetorno, aporte, selicRef, arrHorizonte, anos, res };
}

export function MetodoVcm({
  premissas,
  estagio,
  arrPorAno,
  anoReferencia,
  entradas,
  onChange,
}: {
  premissas: Premissa[];
  estagio: EstagioValuation;
  arrPorAno: ArrAno[];
  anoReferencia: number;
  entradas: VcmUIEntradas;
  onChange: (entradas: VcmUIEntradas, valor: number | null) => void;
}) {
  const d = useMemo(
    () => derivar(entradas, premissas, estagio, arrPorAno, anoReferencia),
    [entradas, premissas, estagio, arrPorAno, anoReferencia],
  );

  // mantém o pai em sincronia com o valor calculado (ponto médio presente)
  const valorSintese = d.res ? ((d.res.presentePreMin ?? d.res.presentePostMin) + (d.res.presentePreMax ?? d.res.presentePostMax)) / 2 : null;
  useEffect(() => {
    onChange(entradas, valorSintese);
    // onChange/entradas estáveis o bastante; só o valor importa aqui
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valorSintese]);

  const set = (patch: Partial<VcmUIEntradas>) => onChange({ ...entradas, ...patch }, valorSintese);

  const anosDisponiveis = arrPorAno.filter((a) => a.ano > anoReferencia);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11.5px] text-text-muted">
        Projeta o valuation no ano que o investidor pede (valor de saída) e traz a valor presente descontando pela taxa de
        retorno que ele exige. O <span className="font-medium">ARR do ano-alvo vem do plano</span> (cenário Base); múltiplos e
        taxa saem das premissas e você pode ajustar aqui.
      </p>

      {arrPorAno.length === 0 && (
        <div className="rounded-lg bg-warning-soft px-3 py-2 text-[11.5px] text-warning">
          O plano (cenário Base) ainda não tem ARR projetado para puxar. Preencha a projeção de produtos no Plano primeiro.
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Ano-alvo do investidor</span>
          <select
            value={d.anoAlvo}
            onChange={(e) => set({ anoAlvo: Number(e.target.value) })}
            className="input w-[130px]"
          >
            {anosDisponiveis.map((a) => (
              <option key={a.ano} value={a.ano}>
                {a.ano} ({a.ano - anoReferencia} {a.ano - anoReferencia === 1 ? "ano" : "anos"})
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">ARR projetado no ano-alvo</span>
          <span className="font-mono text-[14px] font-semibold">{brl(d.arrHorizonte)}</span>
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Múltiplo EV/Receita mín.</span>
          <input
            type="number"
            step="0.5"
            min="0"
            value={d.multMin}
            onChange={(e) => set({ multMin: Number(e.target.value) })}
            className="input w-[90px]"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Múltiplo EV/Receita máx.</span>
          <input
            type="number"
            step="0.5"
            min="0"
            value={d.multMax}
            onChange={(e) => set({ multMax: Number(e.target.value) })}
            className="input w-[90px]"
          />
          <span className="text-[9.5px] text-text-faint">{FAIXA_MERCADO.vcm_multiplo}</span>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Taxa de retorno-alvo (% a.a.)</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="5"
              min="0"
              value={Math.round(d.taxaRetorno * 100)}
              onChange={(e) => set({ taxaRetorno: (e.target.value === "" ? 0 : Number(e.target.value)) / 100 })}
              className="input w-[90px]"
            />
            <span className="text-[12px] text-text-muted">%</span>
          </div>
          <span className="text-[9.5px] text-text-faint">
            benchmark {Math.round(d.taxaMin * 100)}–{Math.round(d.taxaMax * 100)}% a.a. · Damodaran (2009)
          </span>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Aporte da rodada (opcional)</span>
          <input
            type="number"
            step="1000"
            min="0"
            value={d.aporte ?? ""}
            onChange={(e) => set({ aporte: e.target.value === "" ? null : Number(e.target.value) })}
            className="input w-[130px]"
            placeholder="—"
          />
        </label>
      </div>

      {/* Leitura da taxa: tradução em múltiplo do capital + comparação com a Selic (só no simulador) */}
      <div className="rounded-lg border border-border-soft bg-bg p-3 text-[11px] leading-relaxed text-text-muted">
        {d.anos > 0 && (
          <p>
            <span className="font-medium text-text">Tradução:</span> você oferece{" "}
            <span className="font-mono">{Math.round(d.taxaRetorno * 100)}%</span> ao ano → promete devolver{" "}
            <span className="font-mono font-semibold text-primary-deep">
              ~{Math.pow(1 + d.taxaRetorno, d.anos).toFixed(1)}×
            </span>{" "}
            o capital em {d.anos} {d.anos === 1 ? "ano" : "anos"}.
          </p>
        )}
        <p className="mt-1 text-[10px] text-text-faint">
          Faixa de referência: Damodaran (2009), adotada na literatura brasileira (ex.: UFSC, 2021).
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border-soft pt-2 text-[10.5px]">
          <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] font-medium text-text-faint">
            só no simulador — não entra no PDF
          </span>
          <span>comparando com a Selic/CDI de referência de</span>
          <span className="flex items-center gap-0.5">
            <input
              type="number"
              step="0.5"
              min="0"
              value={Math.round(d.selicRef * 1000) / 10}
              onChange={(e) => set({ selicRef: e.target.value === "" ? 0 : Number(e.target.value) / 100 })}
              className="input w-[64px] px-1 py-0.5 text-[10.5px]"
            />
            <span>% a.a.</span>
          </span>
          {d.selicRef > 0 && (
            <span>
              → prêmio de{" "}
              <span className="font-mono font-semibold">~{Math.round((d.taxaRetorno - d.selicRef) * 100)} pontos</span> pelo
              risco (≈ {(d.taxaRetorno / d.selicRef).toFixed(1)}× a taxa básica).
            </span>
          )}
        </div>
      </div>

      {d.res ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border-soft bg-bg p-3">
            <div className="text-[10px] text-text-faint">Valor de saída em {d.anoAlvo} (futuro)</div>
            <div className="font-mono text-[14px] font-semibold">
              {brl(d.res.saidaMin)} <span className="text-text-faint">–</span> {brl(d.res.saidaMax)}
            </div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">ARR × múltiplo EV/Receita</div>
          </div>
          <div className="rounded-lg border border-border-soft bg-bg p-3">
            <div className="text-[10px] text-text-faint">Valor presente — post-money</div>
            <div className="font-mono text-[14px] font-semibold">
              {brl(d.res.presentePostMin)} <span className="text-text-faint">–</span> {brl(d.res.presentePostMax)}
            </div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">descontado ÷ {d.res.fatorDesconto.toFixed(2)} ({d.anos} anos)</div>
          </div>
          <div className="rounded-lg border border-primary-soft bg-primary-soft/40 p-3">
            <div className="text-[10px] text-text-faint">Valor presente — pré-money</div>
            <div className="font-mono text-[14px] font-semibold text-primary-deep">
              {d.res.presentePreMin != null
                ? `${brl(d.res.presentePreMin)} – ${brl(d.res.presentePreMax)}`
                : "informe o aporte"}
            </div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">post-money − aporte · é o valor do método</div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-bg px-3 py-2 text-[11.5px] text-text-faint">
          Escolha um ano-alvo posterior ao ano de referência para calcular.
        </div>
      )}
    </div>
  );
}

"use client";

import { calcularScorecard, FATORES_SCORECARD, type ScorecardEntradas } from "@/lib/valuation-metodos";
import { premissaValor, type EstagioValuation, type Premissa } from "@/lib/valuation";

export type ScorecardUIEntradas = { scores: Record<string, number> };

function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

export function medianaDoEstagio(premissas: Premissa[], estagio: EstagioValuation): number {
  return premissaValor(premissas, "mediana_pre_money", "mediana", estagio) ?? 0;
}

export function MetodoScorecard({
  premissas,
  estagio,
  entradas,
  onChange,
}: {
  premissas: Premissa[];
  estagio: EstagioValuation;
  entradas: ScorecardUIEntradas;
  onChange: (entradas: ScorecardUIEntradas, valor: number) => void;
}) {
  const mediana = medianaDoEstagio(premissas, estagio);
  const calc: ScorecardEntradas = { mediana, scores: entradas.scores };
  const r = calcularScorecard(calc, premissas);

  function setScore(chave: string, pct: number) {
    const scores = { ...entradas.scores, [chave]: pct / 100 };
    const res = calcularScorecard({ mediana, scores }, premissas);
    onChange({ scores }, res.valor);
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-text-muted">
        Mediana regional ({estagio}): <span className="font-mono font-semibold">{brl(mediana)}</span>{" "}
        <span className="rounded bg-warning-soft px-1 py-0.5 text-[10px] font-medium text-warning">a validar</span>. O score é o
        quanto cada fator está acima (ou abaixo) de 100% = a média dos concorrentes.
      </p>
      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr className="text-left text-[10.5px] text-text-faint">
            <th className="py-1 pr-2 font-medium">Fator</th>
            <th className="px-2 py-1 font-medium">Peso</th>
            <th className="px-2 py-1 font-medium">Score (% da média)</th>
            <th className="px-2 py-1 text-right font-medium">Contribuição</th>
          </tr>
        </thead>
        <tbody>
          {FATORES_SCORECARD.map((f) => {
            const d = r.detalhe.find((x) => x.chave === f.chave);
            const score = entradas.scores[f.chave] ?? 1;
            return (
              <tr key={f.chave} className="border-t border-border-soft">
                <td className="py-1.5 pr-2">{f.label}</td>
                <td className="px-2 py-1.5 font-mono text-text-muted">{((d?.peso ?? 0) * 100).toFixed(0)}%</td>
                <td className="px-2 py-1.5">
                  <input
                    type="number"
                    step="5"
                    min="0"
                    value={Math.round(score * 100)}
                    onChange={(e) => setScore(f.chave, e.target.value === "" ? 0 : Number(e.target.value))}
                    className="input w-[90px]"
                  />
                </td>
                <td className="px-2 py-1.5 text-right font-mono text-text-muted">{((d?.contribuicao ?? 0) * 100).toFixed(1)}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-text-muted">
          Multiplicador: <span className="font-mono font-semibold">{(r.multiplicador * 100).toFixed(1)}%</span> × mediana
        </span>
        <span className="text-text-muted">
          Pré-money Scorecard: <span className="font-mono font-semibold text-primary-deep">{brl(r.valor)}</span>
        </span>
      </div>
    </div>
  );
}

import Link from "next/link";
import { rotuloMes, type Indicadores, type Premissas, type ResultadoPlano } from "@/lib/plano-mestre";
import { brl, num, pct } from "../formato";

type ItemComparado = { pl: { id: string; nome: string; is_base: boolean }; p: Premissas; r: ResultadoPlano; ind: Indicadores };

/** Os mesmos indicadores para todos os cenários, lado a lado. */
export function ComparativoCenarios({ linhas }: { linhas: ItemComparado[] }) {
  type Coluna = { rotulo: string; valor: (x: ItemComparado) => string };
  const colunas: Coluna[] = [
    { rotulo: "Necessidade de caixa", valor: (x) => (x.r.valeCaixa < 0 ? brl(-x.r.valeCaixa) : "—") },
    { rotulo: "Aportes", valor: (x) => (x.r.totalAportes ? brl(x.r.totalAportes) : "—") },
    { rotulo: "Caixa com programas", valor: (x) => (x.r.totalAportes ? (x.r.valeComProgramas < 0 ? `falta ${brl(-x.r.valeComProgramas)}` : "cobre") : "—") },
    {
      rotulo: "Participação cedida",
      valor: (x) => {
        const total = x.r.diluicoes.reduce((s, d) => {
          if (d.vale === "com_rodada") return s + (d.comRodada?.total ?? 0);
          if (d.vale === "sem_rodada") return s + (d.semRodada?.total ?? 0);
          if (d.vale === "equity") return s + (d.equity ?? 0);
          return s;
        }, 0);
        return total ? pct(total, 2) : "—";
      },
    },
    { rotulo: "Resultado positivo a partir de", valor: (x) => (x.r.breakEven ? rotuloMes(x.r.breakEven) : "não chega") },
    { rotulo: "Receita no horizonte", valor: (x) => brl(x.r.receitaTotal) },
    { rotulo: "Resultado no horizonte", valor: (x) => brl(x.r.resultadoTotal) },
    { rotulo: "MRR no fim", valor: (x) => brl(x.ind.mrrFim) },
    { rotulo: "Clientes no fim", valor: (x) => num(x.ind.clientesFim) },
    { rotulo: "Margem bruta", valor: (x) => (x.ind.margemBrutaPct != null ? pct(x.ind.margemBrutaPct) : "—") },
    { rotulo: "LTV / CAC", valor: (x) => (x.ind.ltvCac != null ? `${num(x.ind.ltvCac)}×` : "—") },
  ];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-text-muted">
            <th className="py-2 text-left" />
            {linhas.map((x) => (
              <th key={x.pl.id} className="px-3 text-right">
                <Link href={`/planos/cenarios/${x.pl.id}`}>{x.pl.nome}</Link>
                {x.pl.is_base && <span className="ml-1 text-[10px] text-cream-deep">BASE</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {colunas.map((c) => (
            <tr key={c.rotulo} className="border-b border-border-soft">
              <td className="py-2 pr-4 text-text-muted">{c.rotulo}</td>
              {linhas.map((x) => (
                <td key={x.pl.id} className="px-3 text-right tabular-nums">
                  {c.valor(x)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

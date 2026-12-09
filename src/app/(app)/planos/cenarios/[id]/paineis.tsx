"use client";

import { rotuloMes, type ConversaoMutuo, type IndicadorAno, type Indicadores, type Premissas, type ProgramaCenario, type ResultadoPlano, type Rodada, type TipoPrograma } from "@/lib/plano-mestre";
import { CampoMes, CampoNumero, CampoPct } from "../../campos";
import { brl, num, pct } from "../../formato";

export type ProgramaCaptacao = { id: string; nome: string; tipo: string; parcelas: { mes: string; valor: number }[] };

const TIPOS: { value: TipoPrograma; label: string }[] = [
  { value: "mutuo_conversivel", label: "Mútuo conversível (aceleradora)" },
  { value: "equity", label: "Investimento com participação (equity)" },
  { value: "subvencao", label: "Subvenção / fomento (não dilui)" },
  { value: "outro", label: "Outro aporte" },
];

export function PainelProgramas({
  premissas,
  resultado,
  programasCaptacao,
  onChange,
  onRodada,
  conversaoPadrao,
}: {
  premissas: Premissas;
  resultado: ResultadoPlano;
  programasCaptacao: ProgramaCaptacao[];
  onChange: (programas: ProgramaCenario[]) => void;
  onRodada: (r: Rodada) => void;
  conversaoPadrao: ConversaoMutuo;
}) {
  const programas = premissas.programas ?? [];
  const set = (i: number, fn: (x: ProgramaCenario) => void) => {
    const novo = structuredClone(programas);
    fn(novo[i]);
    onChange(novo);
  };
  const temMutuo = programas.some((x) => x.tipo === "mutuo_conversivel");

  return (
    <div>
      {programas.length === 0 && <p className="mb-3 text-[12.5px] text-text-muted">Nenhum programa neste cenário.</p>}
      <div className="flex flex-col gap-4">
        {programas.map((prog, i) => {
          const d = resultado.diluicoes[i];
          return (
            <div key={prog.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
                <input className="input !py-1.5 w-64" value={prog.nome} onChange={(e) => set(i, (x) => void (x.nome = e.target.value))} />
                <select
                  className="input !py-1.5 w-72"
                  value={prog.tipo}
                  onChange={(e) =>
                    set(i, (x) => {
                      x.tipo = e.target.value as TipoPrograma;
                      if (x.tipo === "mutuo_conversivel" && !x.conversao) x.conversao = { ...conversaoPadrao };
                    })
                  }
                >
                  {TIPOS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {prog.programa_id && <span className="text-[11px] text-text-muted">vindo de Captação</span>}
                <button className="ml-auto text-xs text-danger" onClick={() => onChange(programas.filter((_, j) => j !== i))}>
                  remover
                </button>
              </div>

              <div className="mt-3 text-[11px] text-text-muted">Parcelas que entram no caixa</div>
              <div className="mt-1 flex flex-col gap-1.5">
                {prog.parcelas.map((parc, k) => (
                  <div key={k} className="flex items-center gap-2 text-[12.5px]">
                    <CampoMes valor={parc.mes} onChange={(v) => set(i, (x) => void (x.parcelas[k].mes = v))} />
                    <CampoNumero valor={parc.valor} onChange={(v) => set(i, (x) => void (x.parcelas[k].valor = v))} prefixo="R$" largura="w-32" />
                    <button className="text-xs text-danger" onClick={() => set(i, (x) => void x.parcelas.splice(k, 1))}>
                      remover
                    </button>
                  </div>
                ))}
                <button
                  className="self-start text-xs font-medium text-primary-deep"
                  onClick={() => set(i, (x) => void x.parcelas.push({ mes: premissas.inicio, valor: 0 }))}
                >
                  + parcela
                </button>
              </div>

              {prog.tipo === "mutuo_conversivel" && prog.conversao && (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px]">
                  <label className="flex items-center gap-2">
                    Teto
                    <CampoNumero valor={prog.conversao.teto} onChange={(v) => set(i, (x) => void (x.conversao!.teto = v))} prefixo="R$" largura="w-32" />
                  </label>
                  <label className="flex items-center gap-2">
                    Desconto na rodada
                    <CampoPct valor={prog.conversao.desconto_pct} onChange={(v) => set(i, (x) => void (x.conversao!.desconto_pct = v))} />
                  </label>
                  <label className="flex items-center gap-2">
                    Rodada mínima
                    <CampoNumero
                      valor={prog.conversao.rodada_minima}
                      onChange={(v) => set(i, (x) => void (x.conversao!.rodada_minima = v))}
                      prefixo="R$"
                      largura="w-28"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Prazo
                    <CampoNumero
                      valor={prog.conversao.prazo_meses}
                      onChange={(v) => set(i, (x) => void (x.conversao!.prazo_meses = v))}
                      sufixo="meses"
                      largura="w-14"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Sem rodada: múltiplo da receita
                    <CampoNumero
                      valor={prog.conversao.multiplo_receita}
                      onChange={(v) => set(i, (x) => void (x.conversao!.multiplo_receita = v))}
                      sufixo="×"
                      largura="w-14"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    Piso
                    <CampoNumero valor={prog.conversao.piso} onChange={(v) => set(i, (x) => void (x.conversao!.piso = v))} prefixo="R$" largura="w-32" />
                  </label>
                  <label className="flex items-center gap-2">
                    Adicional
                    <CampoPct valor={prog.conversao.adicional_pct} onChange={(v) => set(i, (x) => void (x.conversao!.adicional_pct = v))} />
                  </label>
                </div>
              )}

              {prog.tipo === "equity" && (
                <label className="mt-3 flex items-center gap-2 text-[12.5px]">
                  Valuation pré-money
                  <CampoNumero
                    valor={prog.valuation_pre ?? 0}
                    onChange={(v) => set(i, (x) => void (x.valuation_pre = v))}
                    prefixo="R$"
                    largura="w-36"
                  />
                </label>
              )}

              {d && d.valor > 0 && (
                <div className="mt-3 rounded-md bg-bg p-3 text-[12.5px]">
                  <b>Participação cedida:</b>{" "}
                  {d.vale === "nao_dilui" && "não dilui (subvenção ou aporte sem participação)."}
                  {d.vale === "equity" && (d.equity != null ? `${pct(d.equity, 2)} na entrada.` : "informe o valuation pré-money.")}
                  {(d.vale === "com_rodada" || d.vale === "sem_rodada") && (
                    <span>
                      {d.comRodada ? (
                        <span className={d.vale === "com_rodada" ? "font-semibold" : ""}>
                          com a rodada do cenário: {pct(d.comRodada.total, 2)} (valuation {brl(d.comRodada.valuation)}){" · "}
                        </span>
                      ) : (
                        <span className="text-text-muted">sem rodada no cenário · </span>
                      )}
                      <span className={d.vale === "sem_rodada" ? "font-semibold" : ""}>
                        sem rodada: {pct(d.semRodada!.total, 2)} (valuation {brl(d.semRodada!.valuation)}, receita de 12 meses {brl(d.semRodada!.receita12)}
                        {d.semRodada!.foraDoHorizonte ? ", vencimento depois do horizonte: usa os últimos 12 meses do plano" : ""})
                      </span>
                      <span className="text-text-muted"> · vale a opção em negrito</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-[12.5px]">
        <button
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium"
          onClick={() =>
            onChange([
              ...programas,
              {
                id: `prog-${Date.now()}`,
                nome: "Aceleradora (mútuo conversível)",
                tipo: "mutuo_conversivel",
                parcelas: [{ mes: premissas.inicio, valor: 200000 }],
                conversao: { ...conversaoPadrao },
              },
            ])
          }
        >
          + programa hipotético
        </button>
        {programasCaptacao.length > 0 && (
          <select
            className="input !py-1.5 w-80"
            value=""
            onChange={(e) => {
              const pc = programasCaptacao.find((x) => x.id === e.target.value);
              if (!pc) return;
              onChange([
                ...programas,
                {
                  id: `prog-${Date.now()}`,
                  nome: pc.nome,
                  tipo: pc.tipo === "fomento" ? "subvencao" : "mutuo_conversivel",
                  programa_id: pc.id,
                  parcelas: pc.parcelas,
                  conversao: pc.tipo === "fomento" ? undefined : { ...conversaoPadrao },
                },
              ]);
            }}
          >
            <option value="">Trazer de Captação de Investimentos e Fomentos…</option>
            {programasCaptacao.map((pc) => (
              <option key={pc.id} value={pc.id}>
                {pc.nome}
              </option>
            ))}
          </select>
        )}
      </div>

      {temMutuo && (
        <div className="mt-5 border-t border-border pt-4 text-[12.5px]">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={premissas.rodada.ativa} onChange={(e) => onRodada({ ...premissas.rodada, ativa: e.target.checked })} />
            Este cenário prevê uma rodada futura (define a conversão do mútuo)
          </label>
          {premissas.rodada.ativa && (
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
              <label className="flex items-center gap-2">
                Mês
                <CampoMes valor={premissas.rodada.mes} onChange={(v) => onRodada({ ...premissas.rodada, mes: v })} />
              </label>
              <label className="flex items-center gap-2">
                Valor captado
                <CampoNumero valor={premissas.rodada.valor} onChange={(v) => onRodada({ ...premissas.rodada, valor: v })} prefixo="R$" largura="w-32" />
              </label>
              <label className="flex items-center gap-2">
                Valuation pré-money
                <CampoNumero
                  valor={premissas.rodada.valuation_pre}
                  onChange={(v) => onRodada({ ...premissas.rodada, valuation_pre: v })}
                  prefixo="R$"
                  largura="w-36"
                />
              </label>
              <span className="text-text-muted">rodada em {rotuloMes(premissas.rodada.mes)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PainelIndicadores({ ind, anos }: { ind: Indicadores; anos?: IndicadorAno[] }) {
  const itens: { rotulo: string; valor: string; nota?: string }[] = [
    { rotulo: "Necessidade de caixa (sem programas)", valor: ind.necessidadeCaixa > 0 ? brl(ind.necessidadeCaixa) : "não há" },
    { rotulo: "Resultado positivo a partir de", valor: ind.breakEven ? rotuloMes(ind.breakEven) : "não chega" },
    { rotulo: "MRR no fim", valor: brl(ind.mrrFim), nota: `ARR ${brl(ind.arrFim)}` },
    { rotulo: "Clientes pagando no fim", valor: num(ind.clientesFim) },
    { rotulo: "Mensalidade média no fim", valor: ind.ticketMensalidade != null ? brl(ind.ticketMensalidade) : "—" },
    { rotulo: "Margem bruta", valor: ind.margemBrutaPct != null ? pct(ind.margemBrutaPct) : "—", nota: "receita − impostos − CSP" },
    { rotulo: "Margem do resultado", valor: ind.margemResultadoPct != null ? pct(ind.margemResultadoPct) : "—" },
    { rotulo: "Vendas no período", valor: num(ind.vendasTotal) },
    { rotulo: "CAC", valor: ind.cac != null ? brl(ind.cac) : "—", nota: "vendas e marketing ÷ vendas novas" },
    { rotulo: "LTV", valor: ind.ltv != null ? brl(ind.ltv) : "—", nota: `vida média ${ind.vidaMediaMeses ? num(ind.vidaMediaMeses) : "—"} meses` },
    { rotulo: "LTV / CAC", valor: ind.ltvCac != null ? `${num(ind.ltvCac)}×` : "—" },
    {
      rotulo: "CAC payback",
      valor: ind.cacPaybackMeses != null ? `${num(ind.cacPaybackMeses)} meses` : "—",
      nota: "meses de mensalidade com margem bruta para pagar o CAC",
    },
    {
      rotulo: "Burn multiple (último ano)",
      valor: ind.burnMultiple == null ? "não queima caixa" : Number.isFinite(ind.burnMultiple) ? `${num(ind.burnMultiple)}×` : "sem ARR novo",
      nota: "caixa queimado ÷ ARR novo; 1–2× é saudável",
    },
    {
      rotulo: "Crescimento do MRR contratado",
      valor: ind.crescimentoMedioMes != null ? `${pct(ind.crescimentoMedioMes, 1)} ao mês` : "—",
      nota: "média do último ano",
    },
    {
      rotulo: "Consultoria no último mês",
      valor: `${num(ind.horasConsultoriaFim)} h`,
      nota: `≈ ${num(ind.consultorasNecessarias)} pessoa(s) em tempo integral (160 h)`,
    },
  ];
  return (
    <div>
      {ind.mesesAbaixoFatorR > 0 && (
        <div className="mb-3 rounded-lg border border-cream-deep bg-cream p-3 text-[12.5px]">
          <b>Fator R:</b> a folha fica abaixo de 28% da receita em {ind.mesesAbaixoFatorR} mês(es), a partir de{" "}
          {ind.primeiroMesAbaixoFatorR ? rotuloMes(ind.primeiroMesAbaixoFatorR) : "—"}. No Simples, isso leva o serviço para o Anexo V
          (alíquota maior). Opções: subir o pró-labore, registrar a equipe de consultoria como folha, ou calcular o imposto pelo Simples
          para ver o custo.
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {itens.map((i) => (
          <div key={i.rotulo} className="rounded-lg border border-border-soft p-3">
            <div className="text-[11px] text-text-muted">{i.rotulo}</div>
            <div className="mt-1 font-heading text-[16px] font-semibold">{i.valor}</div>
            {i.nota && <div className="text-[11px] text-text-faint">{i.nota}</div>}
          </div>
        ))}
      </div>
      {anos && anos.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-border text-[11px] text-text-muted">
                <th className="py-2 text-left">Ano</th>
                <th className="text-right">Receita</th>
                <th className="text-right">Resultado</th>
                <th className="text-right">Caixa no fim</th>
                <th className="text-right">MRR no fim</th>
                <th className="text-right">Clientes pagando</th>
                <th className="text-right">Vendas</th>
                <th className="text-right">Crescimento/mês</th>
                <th className="text-right">Burn multiple</th>
              </tr>
            </thead>
            <tbody>
              {anos.map((a) => (
                <tr key={a.ano} className="border-b border-border-soft">
                  <td className="py-1.5">{a.ano}</td>
                  <td className="text-right tabular-nums">{brl(a.receita)}</td>
                  <td className="text-right tabular-nums">{brl(a.resultado)}</td>
                  <td className="text-right tabular-nums">{brl(a.caixaFim)}</td>
                  <td className="text-right tabular-nums">{brl(a.mrrFim)}</td>
                  <td className="text-right tabular-nums">{num(a.clientesFim)}</td>
                  <td className="text-right tabular-nums">{num(a.vendas)}</td>
                  <td className="text-right tabular-nums">{a.crescimentoMedioMes != null ? pct(a.crescimentoMedioMes, 1) : "—"}</td>
                  <td className="text-right tabular-nums">
                    {a.burnMultiple == null ? "não queima" : Number.isFinite(a.burnMultiple) ? `${num(a.burnMultiple)}×` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

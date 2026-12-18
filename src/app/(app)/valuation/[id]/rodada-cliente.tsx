"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ESTAGIOS,
  footballField,
  INTRO_ESTAGIO,
  METODO_INFO,
  METODOS,
  METODOS_POR_ESTAGIO,
  ROTULO_ESTAGIO,
  ROTULO_USO_BRASIL,
  type EstagioValuation,
  type MetodoValuation,
  type Premissa,
  type UsoBrasil,
} from "@/lib/valuation";
import { calcularRfs, calcularScorecard } from "@/lib/valuation-metodos";
import { atualizarRodada, excluirRodada, salvarMetodo } from "../actions";
import { MetodoBerkus, calcularBerkusPremissas, type BerkusEntradas } from "./metodo-berkus";
import { MetodoScorecard, medianaDoEstagio, type ScorecardUIEntradas } from "./metodo-scorecard";
import { MetodoRfs, type RfsUIEntradas } from "./metodo-rfs";
import { MetodoVcm, valorVcm, type ArrAno, type VcmUIEntradas } from "./metodo-vcm";
import { MetodoDiluicao, valorDiluicao, type DiluicaoUIEntradas } from "./metodo-diluicao";
import { MetodoMutuo, valorMutuo, type MutuoUIEntradas } from "./metodo-mutuo";
import {
  MetodoMultiploReceita,
  valorMultiploReceita,
  type MultiploReceitaUIEntradas,
} from "./metodo-multiplo-receita";

export type MetodoSalvo = {
  metodo: MetodoValuation;
  valor: number | null;
  peso: number;
  incluir: boolean;
  observacoes: string | null;
  entradas: Record<string, unknown>;
};

export type Plano = { id: string; nome: string; isBase: boolean; arrPorAno: ArrAno[] };

type EstadoMetodo = {
  peso: number;
  incluir: boolean;
  obs: string;
  entradas: Record<string, unknown>;
  /** Valor digitado à mão — usado só pelos métodos sem calculador. */
  valorManual: number | null;
};

const GUIADOS: MetodoValuation[] = ["berkus", "scorecard", "rfs"];
/** Métodos com calculador: o valor é derivado das entradas (reage a estágio/plano). */
const COM_CALCULO: MetodoValuation[] = [
  "berkus",
  "scorecard",
  "rfs",
  "vcm",
  "diluicao",
  "mutuo_conversivel",
  "multiplo_receita",
];

function brl(v: number | null) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function valorPremissa(p: Premissa) {
  if (p.unidade === "brl") return brl(p.valor);
  if (p.unidade === "pct") return `${(p.valor * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  if (p.unidade === "mult") return `${p.valor.toLocaleString("pt-BR")}×`;
  return p.valor.toLocaleString("pt-BR");
}

const ROTULO_GRUPO: Record<string, string> = {
  mediana_pre_money: "Mediana de pré-money (por estágio)",
  multiplo_saida: "Múltiplos de saída do setor",
  taxa_retorno_alvo: "Taxa de retorno-alvo (por estágio)",
  escala_berkus: "Escala do Método Berkus",
  escala_scorecard: "Pesos do Scorecard",
  escala_rfs: "Ajustes do Risk Factor Summation",
};

const COR_USO: Record<UsoBrasil, string> = {
  amplo: "bg-success-soft text-success",
  moderado: "bg-primary-soft text-primary-deep",
  pouco: "bg-warning-soft text-warning",
};

function normalizarEntradas(metodo: MetodoValuation, e: Record<string, unknown>): Record<string, unknown> {
  if (metodo === "berkus") return { pilares: (e.pilares as BerkusEntradas["pilares"]) ?? {} };
  if (metodo === "scorecard") return { scores: (e.scores as ScorecardUIEntradas["scores"]) ?? {} };
  if (metodo === "rfs") return { niveis: (e.niveis as RfsUIEntradas["niveis"]) ?? {} };
  return e;
}

function calcularGuiado(
  metodo: MetodoValuation,
  entradas: Record<string, unknown>,
  premissas: Premissa[],
  estagio: EstagioValuation,
): number | null {
  if (metodo === "berkus") return calcularBerkusPremissas(entradas as BerkusEntradas, premissas);
  if (metodo === "scorecard") {
    const mediana = medianaDoEstagio(premissas, estagio);
    return calcularScorecard({ mediana, scores: (entradas as ScorecardUIEntradas).scores ?? {} }, premissas).valor;
  }
  if (metodo === "rfs") {
    const base = medianaDoEstagio(premissas, estagio);
    return calcularRfs({ base, niveis: (entradas as RfsUIEntradas).niveis ?? {} }, premissas).valor;
  }
  return null;
}

/** Cartão lateral: o que é o método, para que serve e onde se usa. */
function Explicacao({ metodo }: { metodo: MetodoValuation }) {
  const info = METODO_INFO[metodo];
  return (
    <aside className="rounded-xl border border-border bg-bg p-4">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-faint">O que é este método</div>
      <p className="mb-3 text-[12px] leading-relaxed text-text-muted">{info.descricao}</p>
      <div className="mb-3">
        <span className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-medium ${COR_USO[info.usoBrasil]}`}>
          {ROTULO_USO_BRASIL[info.usoBrasil]}
        </span>
        <p className="mt-1 text-[10.5px] leading-snug text-text-faint">{info.usoBrasilNota} (leitura geral de mercado)</p>
      </div>
      <dl className="flex flex-col gap-2 text-[11.5px]">
        <div>
          <dt className="text-text-faint">Fase indicada</dt>
          <dd className="font-medium">{info.fase}</dd>
        </div>
        <div>
          <dt className="text-text-faint">Perfil de investidor</dt>
          <dd className="font-medium">{info.perfilInvestidor}</dd>
        </div>
        <div>
          <dt className="text-text-faint">Para quem</dt>
          <dd className="font-medium">{info.maturidade}</dd>
        </div>
      </dl>
    </aside>
  );
}

export function RodadaCliente({
  rodadaId,
  titulo,
  estagio: estagioInicial,
  metodosSalvos,
  premissas,
  planos,
  planoAtivoId,
  anoReferencia,
}: {
  rodadaId: string;
  titulo: string;
  estagio: EstagioValuation;
  metodosSalvos: MetodoSalvo[];
  premissas: Premissa[];
  planos: Plano[];
  planoAtivoId: string | null;
  anoReferencia: number;
}) {
  const [estagio, setEstagio] = useState<EstagioValuation>(estagioInicial);
  const [planoId, setPlanoId] = useState<string | null>(planoAtivoId);
  const [metodoAtivo, setMetodoAtivo] = useState<MetodoValuation | null>(null);
  const [, startRodada] = useTransition();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);
  const [pendenteSalvar, startSalvar] = useTransition();

  const [editTitulo, setEditTitulo] = useState(false);
  const [tituloLocal, setTituloLocal] = useState(titulo);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [excluindo, startExcluir] = useTransition();

  const arrPorAno = useMemo(() => planos.find((p) => p.id === planoId)?.arrPorAno ?? [], [planos, planoId]);
  const metodosDoEstagio = useMemo(() => METODOS_POR_ESTAGIO[estagio] ?? [], [estagio]);
  const salvosMap = useMemo(() => new Map(metodosSalvos.map((m) => [m.metodo, m])), [metodosSalvos]);

  // Métodos a mostrar: os recomendados do estágio + quaisquer já salvos fora dele.
  const selecionaveis = useMemo(() => {
    const list: MetodoValuation[] = metodosDoEstagio.map((m) => m.metodo);
    for (const s of metodosSalvos) if (!list.includes(s.metodo)) list.push(s.metodo);
    return list;
  }, [metodosDoEstagio, metodosSalvos]);

  const papelDe = (metodo: MetodoValuation) =>
    metodosDoEstagio.find((m) => m.metodo === metodo)?.papel ?? "fora do estágio";

  // Estado inicial de TODOS os métodos (evita faltar estado ao trocar de estágio).
  const [estado, setEstado] = useState<Record<string, EstadoMetodo>>(() => {
    const o: Record<string, EstadoMetodo> = {};
    for (const metodo of Object.keys(METODO_INFO) as MetodoValuation[]) {
      const s = salvosMap.get(metodo);
      o[metodo] = {
        peso: s?.peso ?? 1,
        incluir: s?.incluir ?? false,
        obs: s?.observacoes ?? "",
        entradas: normalizarEntradas(metodo, (s?.entradas as Record<string, unknown>) ?? {}),
        valorManual: s?.valor ?? null,
      };
    }
    return o;
  });

  // Valor efetivo: derivado das entradas (métodos com calculador) ou o valor digitado (demais).
  const valorEfetivo = (metodo: MetodoValuation, st: EstadoMetodo): number | null => {
    if (GUIADOS.includes(metodo)) return calcularGuiado(metodo, st.entradas, premissas, estagio);
    if (metodo === "vcm") return valorVcm(st.entradas as VcmUIEntradas, premissas, estagio, arrPorAno, anoReferencia);
    if (metodo === "diluicao") return valorDiluicao(st.entradas as DiluicaoUIEntradas);
    if (metodo === "mutuo_conversivel") return valorMutuo(st.entradas as MutuoUIEntradas);
    if (metodo === "multiplo_receita")
      return valorMultiploReceita(st.entradas as MultiploReceitaUIEntradas, premissas, arrPorAno, anoReferencia);
    return st.valorManual;
  };

  // Mapa de valores (recalculado a cada render — reage a estágio e plano sem precisar de effect).
  const valores: Record<string, number | null> = {};
  for (const metodo of Object.keys(estado)) valores[metodo] = valorEfetivo(metodo as MetodoValuation, estado[metodo]);

  const ff = footballField(
    Object.entries(estado).map(([metodo, st]) => ({ valor: valores[metodo], peso: st.peso, incluir: st.incluir })),
  );

  function mudar(metodo: MetodoValuation, patch: Partial<EstadoMetodo>) {
    setEstado((e) => ({ ...e, [metodo]: { ...e[metodo], ...patch } }));
    setSalvo(null);
  }
  function mudarEntradas(metodo: MetodoValuation, entradas: Record<string, unknown>) {
    setEstado((e) => ({ ...e, [metodo]: { ...e[metodo], entradas } }));
    setSalvo(null);
  }

  function salvar(metodo: MetodoValuation) {
    const est = estado[metodo];
    const valor = valorEfetivo(metodo, est);
    setSalvando(metodo);
    startSalvar(async () => {
      const r = await salvarMetodo({
        rodadaId,
        metodo,
        valor,
        peso: est.peso,
        incluir: est.incluir,
        observacoes: est.obs.trim() || null,
        entradas: est.entradas,
      });
      setSalvando(null);
      if (!r.error) setSalvo(metodo);
    });
  }

  function escolherEstagio(novo: EstagioValuation) {
    if (novo === estagio) return;
    setEstagio(novo);
    setMetodoAtivo(null);
    startRodada(() => {
      void atualizarRodada(rodadaId, { estagio: novo });
    });
  }
  function escolherPlano(novo: string) {
    setPlanoId(novo);
    startRodada(() => {
      void atualizarRodada(rodadaId, { cenario_id: novo });
    });
  }
  function salvarTitulo() {
    const t = tituloLocal.trim();
    if (!t) return;
    setEditTitulo(false);
    startRodada(() => {
      void atualizarRodada(rodadaId, { titulo: t });
    });
  }

  const premissasPorGrupo = useMemo(() => {
    const m = new Map<string, Premissa[]>();
    for (const p of premissas) {
      const l = m.get(p.grupo) ?? [];
      l.push(p);
      m.set(p.grupo, l);
    }
    return m;
  }, [premissas]);

  const e = metodoAtivo ? estado[metodoAtivo] : null;
  const semCalculador = metodoAtivo ? !COM_CALCULO.includes(metodoAtivo) : false;
  const valorAtivo = metodoAtivo ? valores[metodoAtivo] : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Cabeçalho + ações da rodada */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {editTitulo ? (
            <div className="flex items-center gap-2">
              <input
                value={tituloLocal}
                onChange={(ev) => setTituloLocal(ev.target.value)}
                className="input w-[260px] text-[16px] font-semibold"
                autoFocus
              />
              <button type="button" onClick={salvarTitulo} className="rounded-lg bg-primary px-3 py-1.5 text-[12px] font-medium text-white">
                Salvar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTituloLocal(titulo);
                  setEditTitulo(false);
                }}
                className="text-[12px] text-text-muted"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[22px] font-semibold">{tituloLocal}</h1>
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-medium text-primary-deep">
                {ROTULO_ESTAGIO[estagio]}
              </span>
              <button type="button" onClick={() => setEditTitulo(true)} className="text-[11.5px] text-text-muted underline">
                renomear
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/valuation/${rodadaId}/pdf`}
            className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-primary-deep"
          >
            Baixar PDF
          </Link>
          {confirmarExcluir ? (
            <span className="flex items-center gap-1.5 text-[12px]">
              <span className="text-text-muted">Excluir?</span>
              <button
                type="button"
                disabled={excluindo}
                onClick={() => startExcluir(() => excluirRodada(rodadaId))}
                className="rounded-lg bg-error px-2.5 py-1.5 font-medium text-white disabled:opacity-60"
              >
                {excluindo ? "Excluindo…" : "Sim, excluir"}
              </button>
              <button type="button" onClick={() => setConfirmarExcluir(false)} className="text-text-muted">
                não
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmarExcluir(true)}
              className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-error"
            >
              Excluir
            </button>
          )}
        </div>
      </div>

      {/* Football Field consolidado */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-1 font-heading text-[14px] font-semibold">Faixa consolidada (Football Field)</h2>
        <p className="mb-3 text-[11.5px] text-text-muted">
          A faixa a apresentar. Ela se forma com os métodos que você marcar &quot;incluir&quot; ao preencher. Salve cada método
          antes de baixar o PDF.
        </p>
        {ff ? (
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <div className="text-[10.5px] text-text-faint">Valor síntese (ponderado)</div>
              <div className="font-mono text-[22px] font-bold text-primary-deep">{brl(ff.sintetico)}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-text-faint">Faixa</div>
              <div className="font-mono text-[15px]">
                {brl(ff.min)} <span className="text-text-faint">–</span> {brl(ff.max)}
              </div>
            </div>
            <div className="text-[11px] text-text-faint">{ff.n} método(s) incluído(s)</div>
          </div>
        ) : (
          <p className="text-[12.5px] text-text-faint">
            Nenhum método incluído ainda. Escolha o estágio, depois um método, preencha e marque &quot;incluir na faixa&quot;.
          </p>
        )}
      </div>

      {/* Planejamento usado (afeta VC e Múltiplos de Receita) */}
      {planos.length > 0 && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-faint">Planejamento</span>
            <select value={planoId ?? ""} onChange={(ev) => escolherPlano(ev.target.value)} className="input w-[200px]">
              {planos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                  {p.isBase ? " (Base)" : ""}
                </option>
              ))}
            </select>
            <span className="text-[10.5px] text-text-faint">
              de onde vem o ARR usado pelos métodos que projetam receita (VC, Múltiplos de Receita).
            </span>
          </div>
        </div>
      )}

      {/* Etapa 1 — escolher o estágio */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-faint">1 · Qual estágio quer simular?</div>
        <p className="mb-3 text-[11.5px] text-text-muted">
          O estágio define quais métodos fazem sentido. Você pode trocar quando quiser.
        </p>
        <div className="flex flex-wrap gap-2">
          {ESTAGIOS.map((es) => {
            const ativo = es.valor === estagio;
            return (
              <button
                key={es.valor}
                type="button"
                onClick={() => escolherEstagio(es.valor)}
                className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition ${
                  ativo ? "border-primary bg-primary-soft" : "border-border hover:border-primary/40"
                }`}
              >
                <span className={`text-[12.5px] font-semibold ${ativo ? "text-primary-deep" : ""}`}>{es.rotulo}</span>
                <span className="mt-0.5 max-w-[200px] text-[10px] leading-snug text-text-faint">{es.descricao}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Etapa 2 — explicação do estágio + caixinhas de método */}
      {!metodoAtivo && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-faint">2 · Escolha o método</div>
          <p className="mb-4 max-w-3xl text-[12.5px] leading-relaxed text-text-muted">{INTRO_ESTAGIO[estagio]}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {selecionaveis.map((m) => {
              const info = METODO_INFO[m];
              const st = estado[m];
              const papel = papelDe(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMetodoAtivo(m);
                    setSalvo(null);
                  }}
                  className="flex flex-col rounded-xl border border-border bg-bg p-4 text-left transition hover:border-primary/50"
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-semibold">{METODOS[m].rotulo}</span>
                    {papel === "principal" && (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[9.5px] font-medium text-primary-deep">
                        recomendado
                      </span>
                    )}
                    {st?.incluir && (
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[9.5px] font-medium text-success">
                        na faixa
                      </span>
                    )}
                  </div>
                  <p className="mb-2 text-[11.5px] leading-relaxed text-text-muted">{info.descricao}</p>
                  <div className="mt-auto flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium ${COR_USO[info.usoBrasil]}`}>
                      {ROTULO_USO_BRASIL[info.usoBrasil]}
                    </span>
                    {valores[m] != null && <span className="font-mono text-[11px] text-text-faint">{brl(valores[m])}</span>}
                    <span className="ml-auto text-[11px] font-medium text-primary-deep">usar este método →</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Etapa 3 — preencher o método escolhido */}
      {metodoAtivo && e && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMetodoAtivo(null)}
              className="rounded-lg border border-border px-2.5 py-1 text-[11.5px] text-text-muted"
            >
              ← métodos
            </button>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-faint">3 · Preencher</span>
            <span className="text-[14px] font-semibold">{METODOS[metodoAtivo].rotulo}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                papelDe(metodoAtivo) === "principal" ? "bg-primary-soft text-primary-deep" : "bg-bg text-text-muted"
              }`}
            >
              {papelDe(metodoAtivo)}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_280px]">
            {/* Preenchimento */}
            <div>
              {metodoAtivo === "berkus" && (
                <MetodoBerkus
                  premissas={premissas}
                  entradas={e.entradas as BerkusEntradas}
                  onChange={(entradas) => mudarEntradas("berkus", entradas)}
                />
              )}
              {metodoAtivo === "scorecard" && (
                <MetodoScorecard
                  premissas={premissas}
                  estagio={estagio}
                  entradas={e.entradas as ScorecardUIEntradas}
                  onChange={(entradas) => mudarEntradas("scorecard", entradas)}
                />
              )}
              {metodoAtivo === "rfs" && (
                <MetodoRfs
                  premissas={premissas}
                  estagio={estagio}
                  entradas={e.entradas as RfsUIEntradas}
                  onChange={(entradas) => mudarEntradas("rfs", entradas)}
                />
              )}
              {metodoAtivo === "vcm" && (
                <MetodoVcm
                  premissas={premissas}
                  estagio={estagio}
                  arrPorAno={arrPorAno}
                  anoReferencia={anoReferencia}
                  entradas={e.entradas as VcmUIEntradas}
                  onChange={(entradas) => mudarEntradas("vcm", entradas)}
                />
              )}
              {metodoAtivo === "diluicao" && (
                <MetodoDiluicao
                  entradas={e.entradas as DiluicaoUIEntradas}
                  onChange={(entradas) => mudarEntradas("diluicao", entradas)}
                />
              )}
              {metodoAtivo === "mutuo_conversivel" && (
                <MetodoMutuo
                  entradas={e.entradas as MutuoUIEntradas}
                  onChange={(entradas) => mudarEntradas("mutuo_conversivel", entradas)}
                />
              )}
              {metodoAtivo === "multiplo_receita" && (
                <MetodoMultiploReceita
                  premissas={premissas}
                  arrPorAno={arrPorAno}
                  anoReferencia={anoReferencia}
                  entradas={e.entradas as MultiploReceitaUIEntradas}
                  onChange={(entradas) => mudarEntradas("multiplo_receita", entradas)}
                />
              )}
              {semCalculador && (
                <div className="rounded-lg bg-bg p-3">
                  <p className="mb-2 text-[11.5px] text-text-muted">
                    Este método ainda não tem assistente guiado. Informe o pré-money direto, com uma observação de como chegou
                    nele.
                  </p>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text-faint">Pré-money (R$)</span>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      value={e.valorManual ?? ""}
                      onChange={(ev) =>
                        mudar(metodoAtivo, { valorManual: ev.target.value === "" ? null : Number(ev.target.value) })
                      }
                      className="input w-[180px]"
                      placeholder="—"
                    />
                  </label>
                </div>
              )}

              {/* Controles comuns */}
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-border-soft pt-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">Pré-money {semCalculador ? "" : "calculado"}</span>
                  <span className="font-mono text-[15px] font-semibold text-primary-deep">{brl(valorAtivo)}</span>
                </div>
                <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                  <input
                    type="checkbox"
                    checked={e.incluir}
                    onChange={(ev) => mudar(metodoAtivo, { incluir: ev.target.checked })}
                  />
                  incluir na faixa
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">Peso</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={e.peso}
                    onChange={(ev) => mudar(metodoAtivo, { peso: ev.target.value === "" ? 0 : Number(ev.target.value) })}
                    className="input w-[80px]"
                  />
                </label>
                <label className="flex min-w-[160px] flex-1 flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">Observação</span>
                  <input
                    type="text"
                    value={e.obs}
                    onChange={(ev) => mudar(metodoAtivo, { obs: ev.target.value })}
                    className="input w-full"
                    placeholder="o que embasa este valor"
                  />
                </label>
                <button
                  type="button"
                  disabled={pendenteSalvar && salvando === metodoAtivo}
                  onClick={() => salvar(metodoAtivo)}
                  className="rounded-lg bg-primary px-3.5 py-2 text-[12px] font-medium text-white disabled:opacity-60"
                >
                  {salvando === metodoAtivo ? "Salvando…" : salvo === metodoAtivo ? "Salvo ✓" : "Salvar"}
                </button>
              </div>
            </div>

            {/* Explicação ao lado */}
            <Explicacao metodo={metodoAtivo} />
          </div>
        </div>
      )}

      {/* Premissas de mercado */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-[14px] font-semibold">Premissas de mercado</h2>
          <Link href="/valuation/premissas" className="text-[12px] font-medium text-primary-deep">
            validar / editar →
          </Link>
        </div>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Benchmarks que alimentam os métodos, com fonte e data. Os marcados
          <span className="font-semibold"> [a validar] </span> precisam da sua confirmação com fonte BR.
        </p>
        <div className="flex flex-col gap-4">
          {[...premissasPorGrupo.entries()].map(([grupo, itens]) => (
            <div key={grupo}>
              <div className="mb-1 text-[11.5px] font-semibold">{ROTULO_GRUPO[grupo] ?? grupo}</div>
              <div className="flex flex-col gap-1">
                {itens.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-baseline gap-x-2 text-[11.5px]">
                    <span className="text-text-muted">
                      {p.estagio !== "todos" ? `${p.estagio} · ` : ""}
                      {p.chave}
                    </span>
                    <span className="font-mono font-semibold">{valorPremissa(p)}</span>
                    {p.fonte && <span className="text-text-faint">· {p.fonte}</span>}
                    {!p.validado ? (
                      <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">a validar</span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

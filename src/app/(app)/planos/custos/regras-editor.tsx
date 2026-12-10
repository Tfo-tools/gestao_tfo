"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  COMPORTAMENTOS,
  custoDaRegra,
  DIRECIONADORES,
  LINHAS_DRE,
  linhaDreDoCodigo,
  type Comportamento,
  type Direcionador,
  type Direcionadores,
  type Faixa,
  type ParametrosRegra,
} from "@/lib/plano-mestre";
import type { RegraComDetalhes } from "@/lib/plano-mestre-dados";
import { sugestaoDaConta } from "@/lib/plano-contas-comportamento";
import { excluirRegra, salvarRegra, type RegraEntrada } from "../actions";
import { CampoNumero, CampoPct, EtiquetaOrigem } from "../campos";
import { brl, pct } from "../formato";

type Conta = { id: string; codigo: string; conta: string; descricao: string | null; tipo: string };

const GRUPOS = [
  { value: "estrutura", label: "Estrutura (entra em todo plano)" },
  { value: "evolucao", label: "Evolução (entra quando o plano liga)" },
  { value: "programa", label: "Programa (custo real, pago com recurso de um programa)" },
] as const;

/** Pontos de referência para mostrar quanto a linha custa em diferentes tamanhos de empresa. */
const CENARIOS_EXEMPLO: { rotulo: string; d: Direcionadores }[] = [
  { rotulo: "Hoje (testes)", d: exemplo(0, 3, 0, 3, 96) },
  { rotulo: "10 clientes · R$ 30 mil/mês", d: exemplo(30000, 10, 1, 2, 160) },
  { rotulo: "50 clientes · R$ 120 mil/mês", d: exemplo(120000, 50, 4, 8, 500) },
  { rotulo: "150 clientes · R$ 320 mil/mês", d: exemplo(320000, 150, 8, 16, 1000) },
];

function exemplo(receita: number, ativos: number, novos: number, impl: number, horas: number): Direcionadores {
  return {
    receita,
    receita_consultoria: receita * 0.4,
    receita_mensalidade: receita * 0.6,
    clientes_ativos: ativos,
    clientes_novos: novos,
    clientes_implantacao: impl,
    horas_consultoria: horas,
    notas_fiscais: ativos + impl,
    receita_12m: receita * 12,
    receita_media_ano_anterior: receita,
    equipe_vendas: 2 + Math.ceil(Math.max(0, novos - 1) / 2.2),
    vendas_consultoria: Math.min(novos, 1),
    vendas_diretas: Math.max(0, novos - 1),
    receita_produto: receita * 0.6,
  };
}

function resumoRegra(r: RegraComDetalhes): string {
  const p = r.parametros;
  const base = DIRECIONADORES.find((d) => d.value === p.base)?.label.toLowerCase() ?? "";
  switch (r.comportamento) {
    case "fixo":
      return `${brl(p.valor ?? 0)}/mês`;
    case "escala": {
      const f = (p.faixas ?? []).map((x) => `até ${fmtBase(p.base, x.ate)}: ${brl(x.valor)}`).join(" · ");
      const d = p.depois ? ` · depois +${brl(p.depois.incremento)} a cada ${fmtBase(p.base, p.depois.largura)}${p.depois.fator > 1 ? ` (degrau ${p.depois.fator}× mais largo)` : ""}` : "";
      return `Por ${base}: ${f}${d}`;
    }
    case "percentual":
      return `${pct(p.percentual ?? 0, 1)} da ${base}`;
    case "unitario":
      return `${brl(p.valor ?? 0)} por unidade de ${base}`;
    case "capacidade":
      return `1 pessoa a cada ${p.capacidade ?? 0} de ${base} × ${brl(p.custo_por_pessoa ?? 0)}${p.franquia ? `, acima de ${p.franquia} já atendidos sem contratar` : ""}${p.custo_meia_pessoa ? `, até meia pessoa: ${brl(p.custo_meia_pessoa)}` : ""}${p.minimo ? ` (mínimo ${p.minimo})` : ""}`;
    case "piso_percentual": {
      const bf = DIRECIONADORES.find((d) => d.value === p.base_faixas)?.label.toLowerCase() ?? "";
      const f = (p.faixas ?? []).map((x) => `até ${fmtBase(p.base_faixas, x.ate)}: ${brl(x.valor)}`).join(" · ");
      return `Fixo por ${bf} (${f}); passa a crescer quando ${pct(p.percentual ?? 0, 1)} da ${base} ultrapassa o fixo`;
    }
    case "percentual_faixas":
      return `Por ${base}: ${(p.faixas_pct ?? []).map((x) => `até ${fmtBase(p.base, x.ate)}: ${pct(x.pct, 1)}`).join(" · ")}`;
    case "cronograma":
      return `${(p.valores ?? []).length} mês(es) a partir de ${p.mes_inicio?.slice(0, 7) ?? "?"}${p.repetir_ultimo ? ", repete o último" : ""}`;
    case "fator_r":
      return `Mínimo para folha = ${pct(p.alvo ?? 0.28)} da receita (12 meses)${p.piso ? `, piso ${brl(p.piso)}` : ""}${p.teto ? `, teto ${brl(p.teto)}` : ""}`;
  }
}

function fmtBase(base: Direcionador | undefined, v: number): string {
  const un = DIRECIONADORES.find((d) => d.value === base)?.unidade;
  if (un === "R$") return brl(v);
  return `${v.toLocaleString("pt-BR")}${un === "h" ? " h" : ""}`;
}

export function RegrasEditor({ regras, contas }: { regras: RegraComDetalhes[]; contas: Conta[] }) {
  const [editando, setEditando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todas" | "estrutura" | "evolucao" | "programa">("todas");
  const regrasFiltradas = regras.filter((r) => filtro === "todas" || r.grupo === filtro);
  const contasSemRegra = contas.filter((c) => !regras.some((r) => r.codigo === c.codigo));

  return (
    <div>
      <div className="mb-4 flex items-center gap-2 text-xs">
        {(["todas", "estrutura", "evolucao", "programa"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFiltro(f)}
            className={`rounded-md px-3 py-1.5 ${filtro === f ? "bg-wine-deep text-white" : "border border-border bg-surface"}`}
          >
            {f === "todas" ? "Todas" : f === "evolucao" ? "Evolução" : f === "estrutura" ? "Estrutura" : "Programa"}
          </button>
        ))}
        <button onClick={() => setEditando("nova")} className="ml-auto rounded-lg bg-wine-deep px-4 py-2 text-sm font-medium text-white">
          + Nova linha de custo
        </button>
      </div>

      {editando === "nova" && <FormRegra contas={contas} onFechar={() => setEditando(null)} />}

      {LINHAS_DRE.map((linha) => {
        const lista = regrasFiltradas.filter((r) => linhaDreDoCodigo(r.codigo) === linha.value);
        if (lista.length === 0) return null;
        return (
          <section key={linha.value} className="mb-5 rounded-xl border border-border bg-surface p-5">
            <h2 className="mb-3 font-heading text-[15px] font-semibold">{linha.label}</h2>
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] text-text-muted">
                  <th className="py-2">Linha</th>
                  <th>Como cresce</th>
                  {CENARIOS_EXEMPLO.map((c) => (
                    <th key={c.rotulo} className="text-right">
                      {c.rotulo}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {lista.map((r) => (
                  <FragmentoRegra key={r.id} regra={r} contas={contas} aberta={editando === r.id} onAbrir={() => setEditando(editando === r.id ? null : r.id)} />
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="font-heading text-[15px] font-semibold">Contas sem regra</h2>
        <p className="mt-1 mb-3 text-[12px] text-text-muted">
          Contas do plano de contas que ainda não têm linha de custo, com a leitura de como cada uma costuma se comportar em relação ao
          faturamento. Crie a linha quando ela passar a existir.
        </p>
        <table className="w-full text-[12px]">
          <tbody>
            {contasSemRegra.map((c) => {
              const s = sugestaoDaConta(c.codigo);
              return (
                <tr key={c.id} className="border-b border-border-soft">
                  <td className="py-1.5 pr-3 text-text-muted">{c.codigo}</td>
                  <td className="pr-3">{c.conta}</td>
                  <td className="pr-3">{s ? COMPORTAMENTOS.find((x) => x.value === s.comportamento)?.label : "—"}</td>
                  <td className="text-text-muted">{s?.leitura ?? c.descricao}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function FragmentoRegra({
  regra,
  contas,
  aberta,
  onAbrir,
}: {
  regra: RegraComDetalhes;
  contas: Conta[];
  aberta: boolean;
  onAbrir: () => void;
}) {
  return (
    <>
      <tr id={regra.id} className={`border-b border-border-soft align-top ${regra.ativo ? "" : "text-text-faint"}`}>
        <td className="py-2 pr-3">
          <div className="font-medium">{regra.nome}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-text-muted">
            <span>{regra.codigo}</span>
            <EtiquetaOrigem origem={regra.origem} />
            {regra.grupo !== "estrutura" && (
              <span className="rounded bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary-deep">
                {regra.grupo === "evolucao" ? "evolução" : "programa"}
              </span>
            )}
            {regra.e_folha && <span className="text-[10px] uppercase">folha</span>}
            {!regra.ativo && <span className="text-[10px] uppercase">desativada</span>}
            {(regra.data_inicio || regra.data_fim) && (
              <span>
                {regra.data_inicio ? `de ${regra.data_inicio.slice(0, 7)}` : ""} {regra.data_fim ? `até ${regra.data_fim.slice(0, 7)}` : ""}
              </span>
            )}
          </div>
        </td>
        <td className="max-w-[340px] pr-3 text-text-muted">{resumoRegra(regra)}</td>
        {CENARIOS_EXEMPLO.map((c) => (
          <td key={c.rotulo} className="whitespace-nowrap text-right tabular-nums">
            {regra.comportamento === "cronograma" || regra.comportamento === "fator_r"
              ? "—"
              : brl(custoDaRegra({ ...regra, data_inicio: null, data_fim: null }, "2027-01", c.d))}
          </td>
        ))}
        <td className="pl-3 text-right">
          <button onClick={onAbrir} className="text-xs font-medium text-primary-deep">
            {aberta ? "fechar" : "editar"}
          </button>
        </td>
      </tr>
      {aberta && (
        <tr>
          <td colSpan={3 + CENARIOS_EXEMPLO.length} className="pb-4">
            <FormRegra regra={regra} contas={contas} onFechar={onAbrir} />
          </td>
        </tr>
      )}
    </>
  );
}

function regraVazia(): RegraEntrada {
  return {
    plano_contas_id: null,
    nome: "",
    grupo: "estrutura",
    comportamento: "fixo",
    parametros: { valor: 0 },
    data_inicio: null,
    data_fim: null,
    reajuste_anual_pct: 0,
    origem: "atual",
    como_cobram: null,
    observacoes: null,
    e_folha: false,
    ativo: true,
    ordem: 500,
  };
}

function FormRegra({ regra, contas, onFechar }: { regra?: RegraComDetalhes; contas: Conta[]; onFechar: () => void }) {
  const router = useRouter();
  const [f, setF] = useState<RegraEntrada>(() =>
    regra
      ? {
          id: regra.id,
          plano_contas_id: regra.plano_contas_id,
          nome: regra.nome,
          grupo: regra.grupo,
          comportamento: regra.comportamento,
          parametros: structuredClone(regra.parametros),
          data_inicio: regra.data_inicio,
          data_fim: regra.data_fim,
          reajuste_anual_pct: regra.reajuste_anual_pct,
          origem: regra.origem,
          como_cobram: regra.como_cobram,
          observacoes: regra.observacoes,
          e_folha: regra.e_folha,
          ativo: regra.ativo,
          ordem: regra.ordem,
        }
      : regraVazia(),
  );
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const p = f.parametros;
  const setP = (patch: Partial<ParametrosRegra>) => setF((x) => ({ ...x, parametros: { ...x.parametros, ...patch } }));
  const conta = contas.find((c) => c.id === f.plano_contas_id);
  const sugestao = conta ? sugestaoDaConta(conta.codigo) : null;

  function salvar() {
    iniciar(async () => {
      const res = await salvarRegra(f);
      if (res.error) setErro(res.error);
      else {
        router.refresh();
        onFechar();
      }
    });
  }

  function excluir() {
    if (!f.id) return;
    iniciar(async () => {
      const res = await excluirRegra(f.id!);
      if (res.error) setErro(res.error);
      else {
        router.refresh();
        onFechar();
      }
    });
  }

  const precisaBase = ["escala", "percentual", "unitario", "capacidade"].includes(f.comportamento);

  return (
    <div className="mt-2 rounded-lg border border-primary-fill bg-bg p-4 text-[12.5px]">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Nome da linha</span>
          <input className="input" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Conta do plano de contas</span>
          <select className="input" value={f.plano_contas_id ?? ""} onChange={(e) => setF({ ...f, plano_contas_id: e.target.value || null })}>
            <option value="">—</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.conta}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Como cresce</span>
          <select
            className="input"
            value={f.comportamento}
            onChange={(e) => {
              const c = e.target.value as Comportamento;
              setF({ ...f, comportamento: c, parametros: padraoParametros(c, sugestao?.base) });
            }}
          >
            {COMPORTAMENTOS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-text-faint">{COMPORTAMENTOS.find((c) => c.value === f.comportamento)?.ajuda}</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Grupo</span>
          <select className="input" value={f.grupo} onChange={(e) => setF({ ...f, grupo: e.target.value as RegraEntrada["grupo"] })}>
            {GRUPOS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          {sugestao && <span className="text-[11px] text-text-faint">Leitura desta conta: {sugestao.leitura}</span>}
        </label>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-surface p-3">
        {precisaBase && (
          <label className="mb-3 flex items-center gap-2">
            Cresce com
            <select className="input !py-1.5 w-72" value={p.base ?? "receita"} onChange={(e) => setP({ base: e.target.value as Direcionador })}>
              {DIRECIONADORES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {(f.comportamento === "fixo" || f.comportamento === "unitario") && (
          <label className="flex items-center gap-2">
            {f.comportamento === "fixo" ? "Valor mensal" : "Valor por unidade"}
            <CampoNumero valor={p.valor ?? 0} onChange={(v) => setP({ valor: v })} prefixo="R$" largura="w-28" />
          </label>
        )}

        {f.comportamento === "percentual" && (
          <label className="flex items-center gap-2">
            Percentual
            <CampoPct valor={p.percentual ?? 0} onChange={(v) => setP({ percentual: v })} />
          </label>
        )}

        {f.comportamento === "capacidade" && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Cada pessoa dá conta de
              <CampoNumero valor={p.capacidade ?? 1} onChange={(v) => setP({ capacidade: v })} largura="w-20" />
            </label>
            <label className="flex items-center gap-2">
              Custo mensal por pessoa
              <CampoNumero valor={p.custo_por_pessoa ?? 0} onChange={(v) => setP({ custo_por_pessoa: v })} prefixo="R$" largura="w-28" />
            </label>
            <label className="flex items-center gap-2">
              Mínimo de pessoas
              <CampoNumero valor={p.minimo ?? 0} onChange={(v) => setP({ minimo: v })} largura="w-14" />
            </label>
            <label className="flex items-center gap-2">
              Já atendido sem contratar
              <CampoNumero valor={p.franquia ?? 0} onChange={(v) => setP({ franquia: v })} largura="w-16" />
            </label>
            <label className="flex items-center gap-2">
              Custo até meia pessoa (0 = pessoa inteira)
              <CampoNumero valor={p.custo_meia_pessoa ?? 0} onChange={(v) => setP({ custo_meia_pessoa: v || undefined })} prefixo="R$" largura="w-24" />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.equipe === "vendas"} onChange={(e) => setP({ equipe: e.target.checked ? "vendas" : undefined })} />
              conta como equipe de vendas
            </label>
          </div>
        )}

        {f.comportamento === "piso_percentual" && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2">
              Degraus do fixo por
              <select className="input !py-1.5 w-72" value={p.base_faixas ?? "receita_12m"} onChange={(e) => setP({ base_faixas: e.target.value as Direcionador })}>
                {DIRECIONADORES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <EditorEscala p={{ ...p, base: p.base_faixas }} setP={setP} />
            <label className="flex items-center gap-2">
              Alvo sobre a receita (só conta quando passa do fixo)
              <CampoPct valor={p.percentual ?? 0} onChange={(v) => setP({ percentual: v })} />
            </label>
          </div>
        )}

        {f.comportamento === "percentual_faixas" && (
          <div className="flex flex-col gap-1.5">
            {(p.faixas_pct ?? []).map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                até
                <CampoNumero
                  valor={x.ate}
                  onChange={(v) => setP({ faixas_pct: (p.faixas_pct ?? []).map((y, j) => (j === i ? { ...y, ate: v } : y)) })}
                  prefixo="R$"
                  largura="w-32"
                />
                aplica
                <CampoPct
                  valor={x.pct}
                  onChange={(v) => setP({ faixas_pct: (p.faixas_pct ?? []).map((y, j) => (j === i ? { ...y, pct: v } : y)) })}
                />
                <button className="text-xs text-danger" onClick={() => setP({ faixas_pct: (p.faixas_pct ?? []).filter((_, j) => j !== i) })}>
                  remover
                </button>
              </div>
            ))}
            <button
              className="self-start text-xs font-medium text-primary-deep"
              onClick={() => setP({ faixas_pct: [...(p.faixas_pct ?? []), { ate: 0, pct: 0 }] })}
            >
              + faixa
            </button>
          </div>
        )}

        {f.comportamento === "escala" && <EditorEscala p={p} setP={setP} />}

        {f.comportamento === "cronograma" && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2">
              A partir de
              <input
                type="month"
                className="input !py-1.5 w-[150px]"
                value={p.mes_inicio?.slice(0, 7) ?? ""}
                onChange={(e) => setP({ mes_inicio: e.target.value ? `${e.target.value}-01` : undefined })}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Valores mês a mês (separe por ponto e vírgula)</span>
              <input
                className="input"
                defaultValue={(p.valores ?? []).map((v) => String(v).replace(".", ",")).join("; ")}
                onChange={(e) =>
                  setP({
                    valores: e.target.value
                      .split(";")
                      .map((x) => Number(x.trim().replace(/\./g, "").replace(",", ".")))
                      .filter((x) => Number.isFinite(x)),
                  })
                }
              />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!p.repetir_ultimo} onChange={(e) => setP({ repetir_ultimo: e.target.checked })} />
              Depois do último mês, repetir o último valor
            </label>
          </div>
        )}

        {f.comportamento === "fator_r" && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Folha mínima sobre a receita (12 meses)
              <CampoPct valor={p.alvo ?? 0.28} onChange={(v) => setP({ alvo: v })} />
            </label>
            <label className="flex items-center gap-2">
              Piso mensal
              <CampoNumero valor={p.piso ?? 0} onChange={(v) => setP({ piso: v })} prefixo="R$" largura="w-28" />
            </label>
            <label className="flex items-center gap-2">
              Teto mensal (0 = sem teto)
              <CampoNumero valor={p.teto ?? 0} onChange={(v) => setP({ teto: v || null })} prefixo="R$" largura="w-28" />
            </label>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-4 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Começa em</span>
          <input
            type="month"
            className="input"
            value={f.data_inicio?.slice(0, 7) ?? ""}
            onChange={(e) => setF({ ...f, data_inicio: e.target.value ? `${e.target.value}-01` : null })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Termina em</span>
          <input
            type="month"
            className="input"
            value={f.data_fim?.slice(0, 7) ?? ""}
            onChange={(e) => setF({ ...f, data_fim: e.target.value ? fimDoMes(e.target.value) : null })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Reajuste anual</span>
          <CampoPct valor={f.reajuste_anual_pct} onChange={(v) => setF({ ...f, reajuste_anual_pct: v })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Origem do número</span>
          <select className="input" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value as RegraEntrada["origem"] })}>
            <option value="atual">Dado atual (de vocês)</option>
            <option value="premissa">Premissa (estimativa)</option>
            <option value="lacuna">Lacuna (falta o número)</option>
          </select>
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Como é cobrado hoje</span>
          <textarea className="input" rows={2} value={f.como_cobram ?? ""} onChange={(e) => setF({ ...f, como_cobram: e.target.value || null })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Observações</span>
          <textarea className="input" rows={2} value={f.observacoes ?? ""} onChange={(e) => setF({ ...f, observacoes: e.target.value || null })} />
        </label>
      </div>

      <div className="mt-3 flex items-center gap-5">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.e_folha} onChange={(e) => setF({ ...f, e_folha: e.target.checked })} />
          Conta como folha (Fator R)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />
          Ativa
        </label>
        {erro && <span className="text-xs text-danger">{erro}</span>}
        <div className="ml-auto flex gap-2">
          {f.id && (
            <button onClick={excluir} disabled={pendente} className="rounded-lg border border-danger px-3 py-2 text-xs text-danger">
              Excluir
            </button>
          )}
          <button onClick={onFechar} className="rounded-lg border border-border px-3 py-2 text-xs">
            Cancelar
          </button>
          <button onClick={salvar} disabled={pendente} className="rounded-lg bg-wine-deep px-4 py-2 text-xs font-medium text-white">
            {pendente ? "Salvando…" : "Salvar regra"}
          </button>
        </div>
      </div>
    </div>
  );
}

function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return `${mes}-${String(ultimo).padStart(2, "0")}`;
}

function padraoParametros(c: Comportamento, base?: Direcionador): ParametrosRegra {
  switch (c) {
    case "fixo":
      return { valor: 0 };
    case "escala":
      return { base: base ?? "receita", faixas: [{ ate: 20000, valor: 0 }], depois: { largura: 20000, incremento: 0, fator: 1.5 } };
    case "percentual":
      return { base: base ?? "receita", percentual: 0 };
    case "unitario":
      return { base: base ?? "clientes_ativos", valor: 0 };
    case "capacidade":
      return { base: base ?? "clientes_novos", capacidade: 1, custo_por_pessoa: 0, minimo: 0 };
    case "cronograma":
      return { mes_inicio: undefined, valores: [] };
    case "fator_r":
      return { alvo: 0.28, piso: 0, teto: null };
    case "piso_percentual":
      return { base: "receita", percentual: 0.08, base_faixas: "receita_12m", faixas: [{ ate: 200000, valor: 5000 }] };
    case "percentual_faixas":
      return { base: base ?? "receita", faixas_pct: [{ ate: 50000, pct: 0 }] };
  }
}

function EditorEscala({ p, setP }: { p: ParametrosRegra; setP: (patch: Partial<ParametrosRegra>) => void }) {
  const faixas = p.faixas ?? [];
  const setFaixa = (i: number, patch: Partial<Faixa>) => setP({ faixas: faixas.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const depois = p.depois ?? { largura: 0, incremento: 0, fator: 1 };
  const prefixo = DIRECIONADORES.find((d) => d.value === p.base)?.unidade === "R$" ? "R$" : undefined;
  return (
    <div>
      <div className="mb-1 text-[11px] text-text-muted">Faixas de hoje (o valor vale até o limite indicado)</div>
      <div className="flex flex-col gap-1.5">
        {faixas.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            até
            <CampoNumero valor={f.ate} onChange={(v) => setFaixa(i, { ate: v })} prefixo={prefixo} largura="w-28" />
            custa
            <CampoNumero valor={f.valor} onChange={(v) => setFaixa(i, { valor: v })} prefixo="R$" largura="w-24" />
            <button className="text-xs text-danger" onClick={() => setP({ faixas: faixas.filter((_, j) => j !== i) })}>
              remover
            </button>
          </div>
        ))}
        <button
          className="self-start text-xs font-medium text-primary-deep"
          onClick={() => {
            const u = faixas[faixas.length - 1];
            setP({ faixas: [...faixas, { ate: u ? u.ate * 2 : 10000, valor: u?.valor ?? 0 }] });
          }}
        >
          + faixa
        </button>
      </div>
      <div className="mt-3 mb-1 text-[11px] text-text-muted">Depois da última faixa, a linha continua crescendo assim:</div>
      <div className="flex flex-wrap items-center gap-2">
        a cada
        <CampoNumero valor={depois.largura} onChange={(v) => setP({ depois: { ...depois, largura: v } })} prefixo={prefixo} largura="w-28" />
        a mais, soma
        <CampoNumero valor={depois.incremento} onChange={(v) => setP({ depois: { ...depois, incremento: v } })} prefixo="R$" largura="w-24" />
        e o próximo degrau fica
        <CampoNumero valor={depois.fator} onChange={(v) => setP({ depois: { ...depois, fator: v } })} largura="w-16" sufixo="× mais largo" />
      </div>
      <p className="mt-1 text-[11px] text-text-faint">
        Com 1,5×, cada degrau novo exige 50% mais receita (ou clientes) que o anterior: o custo cresce, mas cada vez mais devagar.
      </p>
    </div>
  );
}

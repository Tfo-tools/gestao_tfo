"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CONVERSAO_WOW, type TipoPrograma } from "@/lib/plano-mestre";
import { faltasParaGerar, normalizarRegras, type RegrasPrograma } from "@/lib/captacao";
import { investimentoPadrao } from "@/lib/logica-planejamento";
import { CampoNumero, CampoPct, CampoPctOpcional } from "../planos/campos";
import { gerarPlanoDoPrograma, salvarRegrasPrograma } from "./actions";

const INSTRUMENTOS: { v: TipoPrograma; l: string }[] = [
  { v: "mutuo_conversivel", l: "Mútuo conversível" },
  { v: "equity", l: "Participação (equity)" },
  { v: "subvencao", l: "Subvenção / fomento não reembolsável" },
  { v: "outro", l: "Outro" },
];

export type PlanoDoPrograma = { id: string; nome: string; is_base: boolean };

type Aviso = { tipo: "salvando" | "salvo" | "erro"; texto: string };

function AvisoSalvo({ aviso }: { aviso: Aviso }) {
  const cor = aviso.tipo === "erro" ? "bg-danger-soft text-danger" : aviso.tipo === "salvo" ? "bg-success-soft text-success" : "bg-bg text-text-muted";
  return (
    <span role="status" className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${cor}`}>
      {aviso.tipo === "salvo" ? "✓ " : ""}
      {aviso.texto}
    </span>
  );
}

/** Regras do programa usadas para gerar o plano dele a partir do plano base. */
export function RegrasProgramaSection({
  programa,
  planos,
  fases,
}: {
  programa: { id: string; nome: string; tipo: string; regras?: unknown };
  planos: PlanoDoPrograma[];
  fases: string[];
}) {
  const router = useRouter();
  const [r, setR] = useState<RegrasPrograma>(() => normalizarRegras(programa.regras as Partial<RegrasPrograma>, programa.tipo));
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<Aviso | null>(null);
  // Campo mexido por último: o aviso de salvo aparece ao lado dele.
  const [campo, setCampo] = useState<HTMLElement | null>(null);
  const marcarCampo = (e: React.SyntheticEvent) => {
    const alvo = (e.target as HTMLElement).closest("label");
    if (alvo) setCampo(alvo);
  };
  const aviso = (error: string | null): Aviso =>
    error
      ? { tipo: "erro", texto: error }
      : { tipo: "salvo", texto: `Salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h")}` };
  const [aberto, setAberto] = useState(false);
  const [salvando, iniciar] = useTransition();
  const [gerando, iniciarGerar] = useTransition();

  const mudar = (fn: (d: RegrasPrograma) => void) => {
    setR((atual) => {
      const novo = structuredClone(atual);
      fn(novo);
      return novo;
    });
    setSujo(true);
    setMsg(null);
  };
  const salvar = () =>
    iniciar(async () => {
      const res = await salvarRegrasPrograma(programa.id, r);
      setMsg(aviso(res.error));
      if (!res.error) setSujo(false);
    });
  const gerar = () =>
    iniciarGerar(async () => {
      if (sujo) {
        const s = await salvarRegrasPrograma(programa.id, r);
        if (s.error) return setMsg(aviso(s.error));
        setSujo(false);
      }
      const res = await gerarPlanoDoPrograma(programa.id);
      if (res.error) return setMsg(aviso(res.error));
      if (res.planoId) router.push(`/planos/cenarios/${res.planoId}`);
    });
  // Salva sozinho 800 ms depois da última alteração (o "Novo plano" lê o que está gravado).
  const ultimo = useRef(r);
  useEffect(() => {
    if (!sujo) return;
    ultimo.current = r;
    const t = setTimeout(async () => {
      setMsg({ tipo: "salvando", texto: "Salvando…" });
      const res = await salvarRegrasPrograma(programa.id, ultimo.current);
      setMsg(aviso(res.error));
      if (!res.error && ultimo.current === r) setSujo(false);
    }, 800);
    return () => clearTimeout(t);
  }, [r, sujo, programa.id]);
  const faltas = faltasParaGerar(r);
  const verba = { ...investimentoPadrao(), ...(r.investimento ?? {}) };
  const cresc = fases.map((_, i) => r.crescimento_fases?.[i] ?? null);

  return (
    <div className="mb-4 rounded-lg border border-border-soft bg-bg/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setAberto((x) => !x)} className="text-left text-[12.5px] font-semibold">
          {aberto ? "▾" : "▸"} Regras do programa para o plano
          <span className="ml-2 font-normal text-text-muted">
            {INSTRUMENTOS.find((x) => x.v === r.instrumento)?.l}
            {r.valor_planejado ? ` · ${r.valor_planejado.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })}` : " · valor a definir"}
            {` · ${r.desembolso.parcelas} parcela(s)`}
          </span>
        </button>
        <div className="flex items-center gap-2">
          {msg && <AvisoSalvo aviso={msg} />}
          {sujo && (
            <button type="button" onClick={salvar} disabled={salvando} className="rounded-lg bg-wine-deep px-3 py-1.5 text-[11.5px] font-medium text-white">
              {salvando ? "Salvando…" : "Salvar regras"}
            </button>
          )}
          <button
            type="button"
            onClick={gerar}
            disabled={gerando || faltas.length > 0}
            title={faltas.length ? `Falta: ${faltas.join(", ")}` : "Copia o plano base e aplica estas regras"}
            className="rounded-lg border border-primary-fill bg-primary-soft px-3 py-1.5 text-[11.5px] font-medium text-primary-deep disabled:opacity-50"
          >
            {gerando ? "Gerando…" : "+ Gerar plano do programa"}
          </button>
        </div>
      </div>
      {faltas.length > 0 && <p className="mt-1 text-[11px] text-cream-deep">Para gerar o plano, falta: {faltas.join(", ")}.</p>}

      {aberto && (
        <div className="mt-3 flex flex-col gap-3 text-[12.5px]" onChangeCapture={marcarCampo}>
          <p className="text-[11.5px] text-text-muted">Estas regras se salvam sozinhas: o aviso aparece ao lado do campo que você mudar.</p>
          {msg && campo && createPortal(<AvisoSalvo aviso={msg} />, campo)}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Instrumento
              <select
                className="input !py-1.5 w-64"
                value={r.instrumento}
                onChange={(e) =>
                  mudar((d) => {
                    d.instrumento = e.target.value as TipoPrograma;
                    if (d.instrumento === "mutuo_conversivel" && !d.conversao) d.conversao = { ...CONVERSAO_WOW };
                  })
                }
              >
                {INSTRUMENTOS.map((x) => (
                  <option key={x.v} value={x.v}>
                    {x.l}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Faixa do programa
              <CampoNumero valor={r.valor_min ?? 0} onChange={(v) => mudar((d) => void (d.valor_min = v || null))} prefixo="R$" largura="w-28" />
              a
              <CampoNumero valor={r.valor_max ?? 0} onChange={(v) => mudar((d) => void (d.valor_max = v || null))} prefixo="R$" largura="w-28" />
            </label>
            <label className="flex items-center gap-2 font-medium">
              Valor que vamos captar
              <CampoNumero valor={r.valor_planejado ?? 0} onChange={(v) => mudar((d) => void (d.valor_planejado = v || null))} prefixo="R$" largura="w-28" />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Desembolso em
              <CampoNumero valor={r.desembolso.parcelas} onChange={(v) => mudar((d) => void (d.desembolso.parcelas = Math.max(1, Math.round(v))))} largura="w-14" />
              parcela(s) mensais, a 1ª em
              <input
                type="month"
                className="input !py-1.5 w-[150px]"
                value={r.desembolso.inicio ?? ""}
                onChange={(e) => mudar((d) => void (d.desembolso.inicio = e.target.value || null))}
              />
            </label>
            <label className="flex items-center gap-2">
              Horizonte do plano
              <CampoNumero valor={r.horizonte_meses ?? 0} onChange={(v) => mudar((d) => void (d.horizonte_meses = v || null))} largura="w-14" sufixo="meses (0 = o do base)" />
            </label>
            <label className="flex items-center gap-2">
              O crescimento vem
              <select
                className="input !py-1.5 w-72"
                value={r.modo_crescimento}
                onChange={(e) => mudar((d) => void (d.modo_crescimento = e.target.value === "digitado" ? "digitado" : "investimento"))}
              >
                <option value="investimento">da curva com investimento (regra)</option>
                <option value="digitado">do % digitado por fase</option>
              </select>
            </label>
            {r.modo_crescimento === "digitado" && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={r.incluir_evolucao} onChange={(e) => mudar((d) => void (d.incluir_evolucao = e.target.checked))} />
              incluir as linhas de evolução (custos para crescer)
            </label>
            )}
          </div>

          {r.instrumento === "mutuo_conversivel" && r.conversao && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-surface p-3">
              <span className="w-full text-[11px] font-semibold text-text-muted">Conversão do mútuo</span>
              <label className="flex items-center gap-2">
                Teto do valuation
                <CampoNumero valor={r.conversao.teto} onChange={(v) => mudar((d) => void (d.conversao!.teto = v))} prefixo="R$" largura="w-28" />
              </label>
              <label className="flex items-center gap-2">
                Desconto sobre a rodada
                <CampoPct valor={r.conversao.desconto_pct} onChange={(v) => mudar((d) => void (d.conversao!.desconto_pct = v))} />
              </label>
              <label className="flex items-center gap-2">
                Rodada mínima
                <CampoNumero valor={r.conversao.rodada_minima} onChange={(v) => mudar((d) => void (d.conversao!.rodada_minima = v))} prefixo="R$" largura="w-28" />
              </label>
              <label className="flex items-center gap-2">
                Prazo
                <CampoNumero valor={r.conversao.prazo_meses} onChange={(v) => mudar((d) => void (d.conversao!.prazo_meses = v))} largura="w-14" sufixo="meses" />
              </label>
              <label className="flex items-center gap-2">
                Sem rodada:
                <CampoNumero valor={r.conversao.multiplo_receita} onChange={(v) => mudar((d) => void (d.conversao!.multiplo_receita = v))} largura="w-14" sufixo="× receita 12 meses, mínimo" />
                <CampoNumero valor={r.conversao.piso} onChange={(v) => mudar((d) => void (d.conversao!.piso = v))} prefixo="R$" largura="w-28" />
              </label>
              <label className="flex items-center gap-2">
                Adicional
                <CampoPct valor={r.conversao.adicional_pct} onChange={(v) => mudar((d) => void (d.conversao!.adicional_pct = v))} />
              </label>
            </div>
          )}
          {r.instrumento === "equity" && (
            <label className="flex items-center gap-2">
              Valuation pré-money
              <CampoNumero valor={r.valuation_pre ?? 0} onChange={(v) => mudar((d) => void (d.valuation_pre = v || null))} prefixo="R$" largura="w-32" />
            </label>
          )}
          {r.instrumento === "subvencao" && (
            <label className="flex items-center gap-2">
              Contrapartida da TFO
              <CampoPct valor={r.contrapartida_pct ?? 0} onChange={(v) => mudar((d) => void (d.contrapartida_pct = v || null))} />
            </label>
          )}

          {r.modo_crescimento === "investimento" && r.instrumento !== "subvencao" && (
            <p className="rounded-lg bg-surface p-3 text-[11.5px] text-text-muted">
              Divisão padrão: {Math.round(verba.comercial_pct * 100)}% marketing e vendas, {Math.round(verba.produto_pct * 100)}% P&amp;D e{" "}
              {Math.round((1 - verba.comercial_pct - verba.produto_pct) * 100)}% reserva, em pelo menos {verba.meses} meses. O investimento leva a empresa para a curva de crescimento mais alta. A venda nova custa{" "}
              {verba.custo_por_venda.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })} de mídia (hipótese). Quando a verba acaba,
              {" "}o faturamento assume a mídia, até {Math.round(verba.midia_receita_pct * 100)}% dele. Você ajusta e vê a comparação com o plano base dentro do plano gerado.
            </p>
          )}
          {r.modo_crescimento === "digitado" && (
          <div className="rounded-lg bg-surface p-3">
            <span className="text-[11px] font-semibold text-text-muted">
              Crescimento ao mês com o programa, por fase de maturidade (vazio = mantém o do plano base)
            </span>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {fases.map((nome, i) => (
                <label key={i} className="flex items-center gap-2">
                  {nome}
                  <CampoPctOpcional
                    valor={cresc[i]}
                    vazio="base"
                    onChange={(v) =>
                      mudar((d) => {
                        const arr = fases.map((_, k) => d.crescimento_fases?.[k] ?? null);
                        arr[i] = v;
                        d.crescimento_fases = arr;
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>
          )}

          {(
            [
              ["link", "Link do edital ou do programa", 1],
              ["etapas", "Etapas, datas e o que cada uma exige", 4],
              ["usos_permitidos", "Em que o dinheiro pode ser usado", 3],
              ["posicionamento", "Como se posicionar (critérios de avaliação, o que pesa)", 4],
            ] as const
          ).map(([k, rot, linhas]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-text-muted">{rot}</span>
              {linhas === 1 ? (
                <input className="input !py-1.5" value={r[k]} onChange={(e) => mudar((d) => void (d[k] = e.target.value))} />
              ) : (
                <textarea className="input" rows={linhas} value={r[k]} onChange={(e) => mudar((d) => void (d[k] = e.target.value))} />
              )}
            </label>
          ))}
        </div>
      )}

      <div className="mt-3 text-[11.5px]">
        <span className="font-semibold text-text-muted">Planos deste programa: </span>
        {planos.length === 0 ? (
          <span className="text-text-muted">nenhum ainda.</span>
        ) : (
          planos.map((p, i) => (
            <span key={p.id}>
              {i > 0 && " · "}
              <Link href={`/planos/cenarios/${p.id}`} className="font-medium text-primary-deep underline">
                {p.nome}
              </Link>
            </span>
          ))
        )}
      </div>
    </div>
  );
}

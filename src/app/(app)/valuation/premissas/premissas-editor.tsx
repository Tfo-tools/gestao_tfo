"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { Premissa, UnidadePremissa } from "@/lib/valuation";
import { ROTULO_ESTAGIO, type EstagioValuation } from "@/lib/valuation";
import { salvarPremissas } from "../actions";

function sufixo(un: UnidadePremissa) {
  return un === "pct" ? "%" : un === "mult" ? "×" : un === "brl" ? "R$" : "";
}
function paraTela(p: Premissa) {
  return p.unidade === "pct" ? Math.round(p.valor * 1000) / 10 : p.valor;
}
function paraBanco(un: UnidadePremissa, tela: number) {
  return un === "pct" ? tela / 100 : tela;
}

type Campo = { id: string; rotulo: string; unidade: UnidadePremissa };

function useCampos(premissas: Premissa[]) {
  return useMemo(() => new Map(premissas.map((p) => [p.id, p])), [premissas]);
}

/** Um card = uma pergunta em português, com 1–2 campos, fonte e o botão de confirmar. */
function Pergunta({
  titulo,
  ajuda,
  campos,
  premissasMap,
  fontePadrao,
}: {
  titulo: string;
  ajuda: string;
  campos: Campo[];
  premissasMap: Map<string, Premissa>;
  fontePadrao: string;
}) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [salvo, setSalvo] = useState(false);

  const linhas = campos.map((c) => premissasMap.get(c.id)).filter((p): p is Premissa => !!p);
  const todosValidados = linhas.length > 0 && linhas.every((p) => p.validado);

  const [valores, setValores] = useState<Record<string, number>>(() =>
    Object.fromEntries(linhas.map((p) => [p.id, paraTela(p)])),
  );
  const [fonte, setFonte] = useState(linhas[0]?.fonte ?? fontePadrao);

  if (linhas.length === 0) return null;

  function confirmar() {
    const itens = linhas.map((p) => ({
      id: p.id,
      valor: paraBanco(p.unidade, valores[p.id] ?? paraTela(p)),
      fonte: fonte.trim() || null,
    }));
    startTransition(async () => {
      const r = await salvarPremissas(itens);
      if (!r.error) {
        setSalvo(true);
        router.refresh();
      }
    });
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-5">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <h3 className="text-[13.5px] font-semibold">{titulo}</h3>
        {todosValidados && !salvo ? (
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-medium text-success">validado</span>
        ) : salvo ? (
          <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-medium text-success">validado agora ✓</span>
        ) : (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[10px] font-medium text-warning">a validar</span>
        )}
      </div>
      <p className="mb-3 text-[11.5px] text-text-muted">{ajuda}</p>

      <div className="flex flex-wrap items-end gap-3">
        {campos.map((c) => {
          const p = premissasMap.get(c.id);
          if (!p) return null;
          return (
            <label key={c.id} className="flex flex-col gap-0.5">
              <span className="text-[10px] text-text-faint">{c.rotulo}</span>
              <div className="flex items-center gap-1">
                {c.unidade === "brl" && <span className="text-[11px] text-text-faint">R$</span>}
                <input
                  type="number"
                  step={c.unidade === "brl" ? "1000" : c.unidade === "pct" ? "1" : "0.5"}
                  value={valores[c.id] ?? ""}
                  onChange={(e) => {
                    setSalvo(false);
                    setValores((v) => ({ ...v, [c.id]: e.target.value === "" ? 0 : Number(e.target.value) }));
                  }}
                  className="input w-[120px]"
                />
                {c.unidade !== "brl" && sufixo(c.unidade) && (
                  <span className="text-[11px] text-text-faint">{sufixo(c.unidade)}</span>
                )}
              </div>
            </label>
          );
        })}
        <label className="flex min-w-[200px] flex-1 flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">De onde veio esse número (fonte)</span>
          <input
            type="text"
            value={fonte}
            onChange={(e) => {
              setSalvo(false);
              setFonte(e.target.value);
            }}
            className="input w-full"
            placeholder="ex.: dado do Distrito, rodada real, conversa com investidor X"
          />
        </label>
        <button
          type="button"
          disabled={pendente}
          onClick={confirmar}
          className="rounded-lg bg-primary px-3.5 py-2 text-[12px] font-medium text-white disabled:opacity-60"
        >
          {pendente ? "Salvando…" : todosValidados || salvo ? "Atualizar" : "Confirmar"}
        </button>
      </div>
    </div>
  );
}

export function PremissasEditor({ premissas }: { premissas: Premissa[] }) {
  const map = useCampos(premissas);
  const [verAvancado, setVerAvancado] = useState(false);

  const porGrupoChaveEstagio = (grupo: string, chave: string, estagio?: string) =>
    premissas.find((p) => p.grupo === grupo && p.chave === chave && (estagio ? p.estagio === estagio : true))?.id;

  const estagiosMediana = premissas
    .filter((p) => p.grupo === "mediana_pre_money")
    .map((p) => p.estagio as EstagioValuation);
  const estagiosTaxa = [...new Set(premissas.filter((p) => p.grupo === "taxa_retorno_alvo").map((p) => p.estagio))];

  const pendentes = premissas.filter((p) => !p.validado).length;

  // ids já usados nas perguntas essenciais (o resto vai para o avançado)
  const idsEssenciais = new Set<string>();
  const add = (id?: string) => id && idsEssenciais.add(id);

  const essenciais: { titulo: string; ajuda: string; campos: Campo[]; fonte: string }[] = [];

  for (const est of estagiosMediana) {
    const id = porGrupoChaveEstagio("mediana_pre_money", "mediana", est);
    add(id);
    if (id)
      essenciais.push({
        titulo: `Quanto vale, em média, uma startup como a nossa em ${ROTULO_ESTAGIO[est] ?? est}?`,
        ajuda:
          "É o valor pré-money mediano de referência do estágio. Alimenta o Scorecard e o RFS (que ajustam esse número pra cima ou pra baixo conforme a nossa realidade).",
        campos: [{ id, rotulo: "Valor pré-money mediano", unidade: "brl" }],
        fonte: map.get(id)?.fonte ?? "",
      });
  }

  {
    const min = porGrupoChaveEstagio("multiplo_saida", "ev_receita_min");
    const max = porGrupoChaveEstagio("multiplo_saida", "ev_receita_max");
    add(min);
    add(max);
    if (min && max)
      essenciais.push({
        titulo: "Numa venda futura, por quantas vezes a receita anual a empresa é avaliada?",
        ajuda:
          "O múltiplo EV/Receita. Usado no Venture Capital Method pra estimar o valor de saída (ARR do ano-alvo × múltiplo). Faixa típica de SaaS.",
        campos: [
          { id: min, rotulo: "Mínimo", unidade: "mult" },
          { id: max, rotulo: "Máximo", unidade: "mult" },
        ],
        fonte: map.get(min)?.fonte ?? "",
      });
  }

  for (const est of estagiosTaxa) {
    const min = porGrupoChaveEstagio("taxa_retorno_alvo", "min", est);
    const max = porGrupoChaveEstagio("taxa_retorno_alvo", "max", est);
    add(min);
    add(max);
    if (min && max)
      essenciais.push({
        titulo: `Que retorno anual o investidor exige em ${ROTULO_ESTAGIO[est as EstagioValuation] ?? est}?`,
        ajuda:
          "A taxa de retorno-alvo. Quanto maior, mais o valor futuro é descontado ao trazer para valor presente no Venture Capital Method.",
        campos: [
          { id: min, rotulo: "Mínimo", unidade: "pct" },
          { id: max, rotulo: "Máximo", unidade: "pct" },
        ],
        fonte: map.get(min)?.fonte ?? "",
      });
  }

  const avancadas = premissas
    .filter((p) => !idsEssenciais.has(p.id))
    .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.chave.localeCompare(b.chave));

  const rotuloGrupo: Record<string, string> = {
    escala_berkus: "Método Berkus — tetos",
    escala_rfs: "Risk Factor Summation — ajuste por nível de risco",
    escala_scorecard: "Scorecard — pesos dos fatores",
    multiplo_saida: "Múltiplos de saída (EV/EBITDA)",
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-1 font-heading text-[14px] font-semibold">Validar os números de mercado</h2>
        <p className="text-[12px] text-text-muted">
          São os benchmarks que alimentam os cálculos de valuation. Você não precisa saber a teoria: cada card traz a
          pergunta em português, o valor que está em uso e de onde ele veio. Confirme o que estiver certo, ajuste o que não
          estiver, e diga a fonte. {pendentes > 0 ? `Faltam ${pendentes} a validar.` : "Tudo validado."}
        </p>
      </div>

      {essenciais.map((b, i) => (
        <Pergunta key={i} titulo={b.titulo} ajuda={b.ajuda} campos={b.campos} premissasMap={map} fontePadrao={b.fonte} />
      ))}

      <div>
        <button
          type="button"
          onClick={() => setVerAvancado((v) => !v)}
          className="text-[12.5px] font-medium text-primary-deep"
        >
          {verAvancado ? "▾" : "▸"} Parâmetros avançados dos métodos ({avancadas.length})
        </button>
        {verAvancado && (
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-[11.5px] text-text-muted">
              Escalas internas de cada método. Só mexa se um avaliador pedir ajuste fino — os valores padrão seguem a
              literatura de referência.
            </p>
            {avancadas.map((p) => (
              <Pergunta
                key={p.id}
                titulo={`${rotuloGrupo[p.grupo] ?? p.grupo} · ${p.chave}`}
                ajuda={p.observacoes?.replace(/\[a validar[^\]]*\]/gi, "").trim() || "Parâmetro do método."}
                campos={[{ id: p.id, rotulo: "Valor", unidade: p.unidade }]}
                premissasMap={map}
                fontePadrao={p.fonte ?? ""}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

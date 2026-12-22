"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  aplicarProduto,
  calcularIndicadores,
  CONVERSAO_WOW,
  indicadoresPorAno,
  rotuloMes,
  normalizarPremissas,
  premissasSemInvestimento,
  simularPlano,
  type Premissas,
  type ProdutoConfig,
  type ProgramaCenario,
  type ProgramaExecucao,
  type Regra,
} from "@/lib/plano-mestre";
import { PainelProgramas, PainelIndicadores, type ProgramaCaptacao } from "./paineis";
import { DecisaoFatorR, TabelaEbitda } from "./resultado";
import { PainelLogica } from "./painel-logica";
import type { ParametrosTributarios } from "@/lib/impostos";
import { salvarPremissas } from "../../actions";
import type { CambioPlano } from "@/lib/plano-mestre-dados";
import { PainelIndices } from "./indices";
import { CampoMes, CampoNumero, CampoPct, Secao, SecaoFechada } from "../../campos";
import { brl, num } from "../../formato";
import { BotoesVisao, type Visao } from "../../grade";

type Props = {
  id: string;
  nomeInicial: string;
  isBase: boolean;
  premissasIniciais: Premissas;
  regras: Regra[];
  produto: ProdutoConfig | null;
  programasCaptacao: ProgramaCaptacao[];
  tributos: ParametrosTributarios;
  programasAprovados: ProgramaExecucao[];
  cambio: CambioPlano;
};

export function PlanoEditor({
  id,
  nomeInicial,
  isBase,
  premissasIniciais,
  regras,
  produto,
  programasCaptacao,
  tributos,
  programasAprovados,
  cambio,
}: Props) {
  const [nome, setNome] = useState(nomeInicial);
  const [p, setP] = useState<Premissas>(premissasIniciais);
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const [visao, setVisao] = useState<Visao>("ano");
  const [apoio, setApoio] = useState(false);

  // Normaliza de novo a cada mudança: incluir uma parcela de investimento já aciona a regra na tela.
  const pCalculo = useMemo(() => aplicarProduto(normalizarPremissas(p), produto), [p, produto]);
  const r = useMemo(
    () => simularPlano(pCalculo, regras, tributos, programasAprovados, cambio),
    [pCalculo, regras, tributos, programasAprovados, cambio],
  );
  const rV = useMemo(
    () => (pCalculo.fator_r_decisao === "anexo_v" ? r : simularPlano({ ...pCalculo, fator_r_decisao: "anexo_v" }, regras, tributos, programasAprovados, cambio)),
    [r, pCalculo, regras, tributos, programasAprovados, cambio],
  );
  const rC = useMemo(
    () =>
      pCalculo.fator_r_decisao === "complementar"
        ? r
        : simularPlano({ ...pCalculo, fator_r_decisao: "complementar" }, regras, tributos, programasAprovados, cambio),
    [r, pCalculo, regras, tributos, programasAprovados, cambio],
  );
  // Plano com investimento: o mesmo plano sem ele é a régua da prova.
  const rBase = useMemo(
    () => (pCalculo.investimento ? simularPlano(premissasSemInvestimento(pCalculo), regras, tributos, programasAprovados, cambio) : null),
    [pCalculo, regras, tributos, programasAprovados, cambio],
  );
  const ind = useMemo(() => calcularIndicadores(r, pCalculo), [r, pCalculo]);
  const porAno = useMemo(() => indicadoresPorAno(r), [r]);

  function mudar(fn: (rascunho: Premissas) => void) {
    setP((atual) => {
      const novo = normalizarPremissas(structuredClone(atual));
      fn(novo);
      return novo;
    });
    setSujo(true);
    setMsg(null);
  }

  function salvar() {
    iniciar(async () => {
      const res = await salvarPremissas(id, p, nome);
      setMsg(res.error ?? "Plano salvo.");
      if (!res.error) setSujo(false);
    });
  }

  const resumoProgramas = (p.programas ?? []).length
    ? (p.programas ?? []).map((x) => `${x.nome}, ${brl(x.parcelas.reduce((t, y) => t + (y.valor || 0), 0))}`).join(" · ")
    : "nenhum neste cenário";

  return (
    <div className="max-w-[1180px]">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <input
            className="w-[420px] rounded-lg border border-transparent bg-transparent px-2 py-1 font-heading text-[22px] font-semibold hover:border-border focus:border-primary-fill focus:outline-none"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSujo(true);
            }}
          />
          {isBase && <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold text-cream-deep">BASE</span>}
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className="text-xs text-text-muted">{msg}</span>}
          {sujo && !msg && <span className="text-xs text-cream-deep">Alterações não salvas</span>}
          <button onClick={salvar} disabled={salvando} className="rounded-lg bg-wine-deep px-5 py-2.5 text-sm font-medium text-white">
            {salvando ? "Salvando…" : "Salvar plano"}
          </button>
        </div>
      </div>

      <Secao titulo="Resultado do cenário">
        <div className="mb-3 flex items-center gap-4">
          <BotoesVisao visao={visao} onChange={setVisao} />
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={apoio} onChange={(e) => setApoio(e.target.checked)} />
            mostrar as linhas de apoio (vendas, clientes, MRR, Fator R)
          </label>
        </div>
        <TabelaEbitda meses={r.meses} visao={visao} apoio={apoio} />
        <div className="mt-3 flex gap-4 text-xs font-medium">
          <Link href={`/planos/custos?cenario=${id}`}>Abrir os custos deste cenário →</Link>
          <Link href={`/planos/vendas?cenario=${id}`}>Abrir as vendas deste cenário →</Link>
        </div>
      </Secao>


      <Secao titulo="Indicadores do cenário">
        <div className="mb-4 grid grid-cols-3 gap-3 xl:grid-cols-6">
          <Cartao
            titulo={r.totalAporteSocias > 0 ? "Aporte das sócias" : "Necessidade de caixa"}
            valor={r.totalAporteSocias > 0 ? brl(r.totalAporteSocias) : r.valeCaixa < 0 ? brl(-r.valeCaixa) : "não há"}
            nota={
              r.totalAporteSocias > 0
                ? `com reserva de ${num(p.reserva_caixa_meses)} mês(es) de custo fixo${p.reserva_caixa_inicio ? ` a partir de ${rotuloMes(p.reserva_caixa_inicio)}` : ""}`
                : r.mesVale
                  ? `pior momento em ${rotuloMes(r.mesVale)}`
                  : "o caixa nunca fica negativo"
            }
            destaque
          />
          <Cartao
            titulo="Caixa com os programas"
            valor={r.totalAportes > 0 ? (r.valeComProgramas < 0 ? `falta ${brl(-r.valeComProgramas)}` : "cobre") : "sem programa"}
            nota={r.totalAportes > 0 ? `aportes de ${brl(r.totalAportes)}` : "inclua um programa abaixo"}
          />
          <Cartao titulo="Resultado positivo a partir de" valor={r.breakEven ? rotuloMes(r.breakEven) : "não chega"} nota="e se mantém até o fim" />
          <Cartao titulo={`Receita em ${p.horizonte_meses} meses`} valor={brl(r.receitaTotal)} nota={`resultado ${brl(r.resultadoTotal)}`} />
          <Cartao titulo="Clientes pagando no fim" valor={num(r.clientesFinal)} nota={`${rotuloMes(r.meses[r.meses.length - 1]?.mes ?? p.inicio)}`} />
          <Cartao
            titulo="Mensalidade média (mix final)"
            valor={r.ticketMedioMensalidade ? brl(r.ticketMedioMensalidade) : "—"}
            nota="pelo mix da última fase"
          />
        </div>
        <PainelIndicadores ind={ind} anos={porAno} semResumo />
      </Secao>

      <DecisaoFatorR
        atual={r}
        rV={rV}
        rC={rC}
        decisao={p.fator_r_decisao}
        simples={p.imposto.modo === "simples"}
        pendente={sujo}
        onDecidir={(d) => mudar((x) => void (x.fator_r_decisao = d))}
      />

      <SecaoFechada
        titulo="Lógica do plano: como cada linha cresce"
        resumo={p.logica.versao === 1 ? "lógica anterior" : pCalculo.investimento ? "curva com investimento" : "sem investimento"}
        ajuda="Mídia e vendas puxam os clientes; a entrega acompanha as vendas; o administrativo sobe em degraus; o P&D segue um % da receita do próprio ano; e o pró-labore completa só a folha que faltar para o Fator R."
      >
        <PainelLogica p={pCalculo} resultado={r} base={rBase} simular={(x) => simularPlano(x, regras, tributos, programasAprovados, cambio)} mudar={mudar} />
      </SecaoFechada>

      <SecaoFechada
        titulo="Premissas gerais: contratos, preços, impostos e caixa"
        resumo={`início em ${rotuloMes(p.inicio)}, ${num(p.horizonte_meses)} meses, caixa inicial de ${brl(p.caixa_inicial)}`}
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={p.incluir_evolucao} onChange={(e) => mudar((d) => void (d.incluir_evolucao = e.target.checked))} />
            incluir as linhas de <b>evolução</b> (contratações e investimentos para crescer)
          </label>
          <label className="flex items-center gap-2">
            Início do plano
            <CampoMes valor={p.inicio} onChange={(v) => mudar((d) => void (d.inicio = v))} />
          </label>
          <label className="flex items-center gap-2">
            Horizonte
            <CampoNumero valor={p.horizonte_meses} onChange={(v) => mudar((d) => void (d.horizonte_meses = v))} largura="w-14" sufixo="meses" />
          </label>
          {p.maturidade?.ativo ? (
            <span className="text-text-muted">Renovação no aniversário: pelas fases de maturidade (Plano de vendas)</span>
          ) : (
            <label className="flex items-center gap-2">
              Renovam no aniversário do contrato (anual)
              <CampoPct valor={p.renovacao_anual_pct} onChange={(v) => mudar((d) => void (d.renovacao_anual_pct = v))} />
            </label>
          )}
          {p.reajuste_precos !== "ipca" && (
            <label className="flex items-center gap-2">
              Reajuste anual dos preços
              <CampoPct valor={p.reajuste_anual_pct} onChange={(v) => mudar((d) => void (d.reajuste_anual_pct = v))} />
            </label>
          )}
          <label className="flex items-center gap-2">
            Imposto
            <select
              className="input !py-1.5 w-44"
              value={p.imposto.modo}
              onChange={(e) => mudar((d) => void (d.imposto.modo = e.target.value as "fixo" | "simples"))}
            >
              <option value="fixo">Alíquota fixa</option>
              <option value="simples">Simples (Fator R)</option>
            </select>
            {p.imposto.modo === "fixo" && <CampoPct valor={p.imposto.aliquota} onChange={(v) => mudar((d) => void (d.imposto.aliquota = v))} />}
          </label>
          <label className="flex items-center gap-2">
            Caixa inicial
            <CampoNumero valor={p.caixa_inicial} onChange={(v) => mudar((d) => void (d.caixa_inicial = v))} prefixo="R$" largura="w-28" />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-text-faint">
          Contrato de 12 meses: o cliente só pode sair no aniversário. &quot;Simples (Fator R)&quot; calcula a alíquota efetiva pelo anexo III
          ou V, a partir da folha (linhas marcadas como folha nas regras).
        </p>
      </SecaoFechada>

      <SecaoFechada
        titulo="Inflação, câmbio e reserva de caixa"
        resumo={`reserva de ${num(p.reserva_caixa_meses)} mês(es) de custo fixo`}
        ajuda="Projeções oficiais do Boletim Focus (Banco Central). O número fica gravado com a data do boletim e só muda quando você decide atualizar."
      >
        <PainelIndices p={p} cambio={cambio} mudar={mudar} />
      </SecaoFechada>

      <SecaoFechada
        titulo="Programas: fomento, aceleração e investimento"
        resumo={resumoProgramas}
        ajuda="Programas aprovados (Centelha) entram sozinhos, pela prestação de contas: a despesa paga pelo programa aparece no resultado e o mesmo valor entra em aportes. Aqui você inclui programas ainda não aprovados (ex.: WOW) para simular."
      >
        <PainelProgramas
          premissas={p}
          resultado={r}
          programasCaptacao={programasCaptacao}
          onChange={(programas: ProgramaCenario[]) => mudar((d) => void (d.programas = programas))}
          onRodada={(rodada) => mudar((d) => void (d.rodada = rodada))}
          conversaoPadrao={CONVERSAO_WOW}
        />
      </SecaoFechada>


    </div>
  );
}

function Cartao({ titulo, valor, nota, destaque }: { titulo: string; valor: string; nota?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? "border-wine bg-wine-soft" : "border-border bg-surface"}`}>
      <div className="text-[11px] text-text-muted">{titulo}</div>
      <div className="mt-1 font-heading text-[19px] font-semibold">{valor}</div>
      {nota && <div className="mt-0.5 text-[11px] text-text-faint">{nota}</div>}
    </div>
  );
}

"use client";

/**
 * CAIXA DE ENTRADA (/entrada): um documento chega (colado/escolhido — é aqui que o atalho do
 * iPhone/Mac deve abrir, em vez de cair direto no lançamento) e VOCÊ escolhe o destino.
 *
 * Direto daqui (sobe pelo servidor, base64, ~até 3 MB):
 *   • Despesa  → anexa comprovante / fatura-NF a uma despesa que já existe
 *   • Centelha → cotação de uma rúbrica
 *   • Documento→ cria um documento na área Documentos
 * Levando o arquivo:
 *   • Nova despesa → abre o Custos com o arquivo já carregado (a IA lê a nota)
 * Abrindo a tela certa (anexo direto por lá):
 *   • Evidência de atividade, Viagem, Tarefa
 */

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArquivoColavel } from "@/components/arquivo-colavel";
import { fileParaBase64, LIMITE_UPLOAD_SERVIDOR } from "@/lib/arquivo-base64";
import { guardarEntrada } from "@/lib/entrada-arquivo";
import { anexarEmDespesa, criarDocumentoEntrada } from "./actions";
import { subirCotacaoServidor } from "../prestacao-de-contas/cotacao-actions";

type Pendente = { id: string; data_gasto: string; valor_total: number; descricao: string | null; conta: string | null; programa_id: string | null };
type Programa = { id: string; nome: string };
type Rubrica = { id: string; nome: string; programa_id: string };

type Destino = "despesa" | "cotacao" | "documento" | null;

function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function dataBR(iso: string) {
  const [a, m, d] = (iso || "").slice(0, 10).split("-");
  return a ? `${d}/${m}/${a.slice(2)}` : iso;
}

export function EntradaTriagem({ pendentes, programas, rubricas, podeDocumentos = true }: { pendentes: Pendente[]; programas: Programa[]; rubricas: Rubrica[]; podeDocumentos?: boolean }) {
  const router = useRouter();
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [destino, setDestino] = useState<Destino>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<{ texto: string; href?: string; rotuloLink?: string } | null>(null);

  // Despesa
  const [tipoAnexo, setTipoAnexo] = useState<"comprovante_pagamento" | "fatura">("comprovante_pagamento");
  const [busca, setBusca] = useState("");
  const [despesaSel, setDespesaSel] = useState<string>("");
  // Cotação
  const [programaSel, setProgramaSel] = useState<string>("");
  const [rubricaSel, setRubricaSel] = useState<string>("");
  // Documento
  const [nomeDoc, setNomeDoc] = useState("");

  const grande = !!arquivo && arquivo.size > LIMITE_UPLOAD_SERVIDOR;

  const pendentesFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return pendentes.slice(0, 40);
    return pendentes
      .filter((d) => [d.descricao, d.conta, brl(d.valor_total), dataBR(d.data_gasto)].filter(Boolean).join(" ").toLowerCase().includes(q))
      .slice(0, 40);
  }, [busca, pendentes]);

  const rubricasDoPrograma = useMemo(() => rubricas.filter((r) => r.programa_id === programaSel), [rubricas, programaSel]);

  function reiniciar(limparArquivo: boolean) {
    setDestino(null);
    setErro(null);
    setDespesaSel("");
    setBusca("");
    setProgramaSel("");
    setRubricaSel("");
    setNomeDoc("");
    if (limparArquivo) setArquivo(null);
  }

  async function base64() {
    return fileParaBase64(arquivo as File);
  }

  async function enviarDespesa() {
    if (!despesaSel) return setErro("Escolha a despesa.");
    setSalvando(true);
    setErro(null);
    const r = await anexarEmDespesa(despesaSel, tipoAnexo, (arquivo as File).name, (arquivo as File).type || null, await base64());
    setSalvando(false);
    if (r.error) return setErro(r.error);
    setFeito({ texto: tipoAnexo === "fatura" ? "Fatura/NF anexada à despesa." : "Comprovante anexado à despesa.", href: "/custos", rotuloLink: "Ver nos Custos" });
    reiniciar(true);
  }

  async function enviarCotacao() {
    if (!programaSel) return setErro("Escolha o programa.");
    if (!rubricaSel) return setErro("Escolha a rúbrica.");
    setSalvando(true);
    setErro(null);
    const r = await subirCotacaoServidor(programaSel, rubricaSel, (arquivo as File).name, (arquivo as File).type || null, await base64());
    setSalvando(false);
    if (r.error) return setErro(r.error);
    setFeito({ texto: "Cotação anexada à rúbrica.", href: "/prestacao-de-contas", rotuloLink: "Ver na prestação" });
    reiniciar(true);
  }

  async function enviarDocumento() {
    if (!nomeDoc.trim()) return setErro("Dê um nome pro documento.");
    setSalvando(true);
    setErro(null);
    const r = await criarDocumentoEntrada(nomeDoc, (arquivo as File).name, (arquivo as File).type || null, await base64());
    setSalvando(false);
    if (r.error) return setErro(r.error);
    setFeito({ texto: "Documento criado.", href: "/documentos", rotuloLink: "Ver em Documentos" });
    reiniciar(true);
  }

  async function irNovaDespesa() {
    if (arquivo) await guardarEntrada(arquivo);
    router.push("/custos");
  }

  // 1) Sem arquivo ainda
  if (!arquivo) {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-4 py-2">
        <Cabecalho />
        {feito && (
          <div className="rounded-xl border border-primary-fill/40 bg-primary-fill/10 p-3 text-[13px]">
            ✓ {feito.texto}{" "}
            {feito.href && (
              <Link href={feito.href} className="font-medium text-primary-deep underline underline-offset-2">
                {feito.rotuloLink}
              </Link>
            )}
            <button type="button" onClick={() => setFeito(null)} className="ml-2 text-text-faint underline">
              enviar outro
            </button>
          </div>
        )}
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="mb-2 text-[13px] text-text-muted">Cole ou escolha o documento que chegou:</p>
          <ArquivoColavel onArquivo={(f) => { setArquivo(f); setFeito(null); }} rotulo="Colar / escolher documento" />
        </div>
      </div>
    );
  }

  // 2) Com arquivo — escolher destino
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 py-2">
      <Cabecalho />

      <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-[13px]">
        <span className="shrink-0">📎</span>
        <span className="min-w-0 flex-1 truncate font-medium">{arquivo.name}</span>
        <button type="button" onClick={() => reiniciar(true)} className="shrink-0 text-[12px] text-text-muted underline underline-offset-2">
          trocar
        </button>
      </div>

      {grande && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          Arquivo acima de 3 MB — por aqui ele não sobe. Abra a tela do destino e anexe por lá, ou mande um arquivo menor.
        </p>
      )}

      {erro && <p className="rounded-lg bg-danger/10 px-3 py-2 text-[12px] text-danger">{erro}</p>}

      {destino === null && (
        <div className="flex flex-col gap-2">
          <p className="text-[12.5px] text-text-faint">Para onde vai este documento?</p>

          <Card titulo="💰 Despesa" sub="Comprovante ou fatura/NF numa despesa que já existe" onClick={() => !grande && setDestino("despesa")} desativado={grande} />
          <Card titulo="📑 Centelha — cotação" sub="Orçamento de uma rúbrica do programa" onClick={() => !grande && setDestino("cotacao")} desativado={grande} />
          {podeDocumentos && <Card titulo="📄 Documento" sub="Guardar na área Documentos" onClick={() => !grande && setDestino("documento")} desativado={grande} />}
          <Card titulo="🧾 Nova despesa" sub="Abrir o lançamento com este arquivo (a IA lê a nota)" onClick={irNovaDespesa} />

          <div className="mt-2 rounded-xl border border-dashed border-border p-3">
            <p className="mb-2 text-[11.5px] text-text-faint">Outros destinos — abrem a tela certa pra você anexar lá:</p>
            <div className="flex flex-wrap gap-2 text-[12px]">
              <Link href="/prestacao-de-contas" className="rounded-lg border border-border px-3 py-1.5 text-text-muted">Evidência de atividade</Link>
              <Link href="/viagens" className="rounded-lg border border-border px-3 py-1.5 text-text-muted">Viagem</Link>
              <Link href="/tarefas" className="rounded-lg border border-border px-3 py-1.5 text-text-muted">Tarefa</Link>
            </div>
          </div>
        </div>
      )}

      {destino === "despesa" && (
        <Bloco titulo="Anexar numa despesa" onVoltar={() => setDestino(null)}>
          <div className="flex gap-2">
            <Opcao ativo={tipoAnexo === "comprovante_pagamento"} onClick={() => setTipoAnexo("comprovante_pagamento")} rotulo="Comprovante de pagamento" />
            <Opcao ativo={tipoAnexo === "fatura"} onClick={() => setTipoAnexo("fatura")} rotulo="Fatura / NF" />
          </div>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar despesa (descrição, valor, conta…)" className="input w-full" />
          <div className="max-h-72 overflow-y-auto rounded-lg border border-border-soft">
            {pendentesFiltradas.length === 0 ? (
              <p className="p-3 text-[12px] text-text-faint">Nenhuma despesa pendente encontrada.</p>
            ) : (
              pendentesFiltradas.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDespesaSel(d.id)}
                  className={`flex w-full flex-col items-start gap-0.5 border-b border-border-soft px-3 py-2 text-left text-[12.5px] last:border-b-0 ${despesaSel === d.id ? "bg-primary-fill/15" : ""}`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="truncate font-medium">{d.descricao || d.conta || "Despesa"}</span>
                    <span className="shrink-0 tabular-nums">{brl(d.valor_total)}</span>
                  </span>
                  <span className="text-[11px] text-text-faint">
                    {dataBR(d.data_gasto)}{d.conta ? ` · ${d.conta}` : ""}{d.programa_id ? " · Centelha" : ""}
                  </span>
                </button>
              ))
            )}
          </div>
          <BotaoSalvar onClick={enviarDespesa} salvando={salvando} desativado={!despesaSel} />
        </Bloco>
      )}

      {destino === "cotacao" && (
        <Bloco titulo="Cotação de rúbrica (Centelha)" onVoltar={() => setDestino(null)}>
          <select value={programaSel} onChange={(e) => { setProgramaSel(e.target.value); setRubricaSel(""); }} className="input w-full">
            <option value="">Escolha o programa…</option>
            {programas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <select value={rubricaSel} onChange={(e) => setRubricaSel(e.target.value)} disabled={!programaSel} className="input w-full disabled:opacity-50">
            <option value="">{programaSel ? "Escolha a rúbrica…" : "Escolha o programa primeiro"}</option>
            {rubricasDoPrograma.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>
          <BotaoSalvar onClick={enviarCotacao} salvando={salvando} desativado={!programaSel || !rubricaSel} />
        </Bloco>
      )}

      {destino === "documento" && (
        <Bloco titulo="Novo documento" onVoltar={() => setDestino(null)}>
          <input value={nomeDoc} onChange={(e) => setNomeDoc(e.target.value)} placeholder="Nome do documento" className="input w-full" />
          <BotaoSalvar onClick={enviarDocumento} salvando={salvando} desativado={!nomeDoc.trim()} />
        </Bloco>
      )}
    </div>
  );
}

function Cabecalho() {
  return (
    <div>
      <h1 className="text-[18px] font-semibold">Caixa de entrada</h1>
      <p className="text-[12.5px] text-text-faint">Um documento por vez — você diz pra onde vai.</p>
    </div>
  );
}

function Card({ titulo, sub, onClick, desativado }: { titulo: string; sub: string; onClick: () => void; desativado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desativado}
      className="flex w-full flex-col items-start gap-0.5 rounded-xl border border-border bg-surface px-4 py-3 text-left transition hover:border-primary-fill disabled:opacity-40"
    >
      <span className="text-[14px] font-medium">{titulo}</span>
      <span className="text-[12px] text-text-faint">{sub}</span>
    </button>
  );
}

function Bloco({ titulo, onVoltar, children }: { titulo: string; onVoltar: () => void; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[14px] font-medium">{titulo}</h2>
        <button type="button" onClick={onVoltar} className="text-[12px] text-text-muted underline underline-offset-2">voltar</button>
      </div>
      {children}
    </div>
  );
}

function Opcao({ ativo, onClick, rotulo }: { ativo: boolean; onClick: () => void; rotulo: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-lg border px-3 py-2 text-[12px] font-medium ${ativo ? "border-primary-fill bg-primary-fill/15 text-primary-deep" : "border-border text-text-muted"}`}
    >
      {rotulo}
    </button>
  );
}

function BotaoSalvar({ onClick, salvando, desativado }: { onClick: () => void; salvando: boolean; desativado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={salvando || desativado}
      className="rounded-lg bg-wine-deep px-4 py-2.5 text-[13px] font-medium text-white disabled:opacity-50"
    >
      {salvando ? "Enviando…" : "Anexar"}
    </button>
  );
}

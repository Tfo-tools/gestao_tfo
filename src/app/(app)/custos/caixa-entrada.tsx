"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  urlDocumentoEntrada,
  buscarDespesasPorDescricao,
  associarDocumento,
  lerDocumentoEntrada,
  lancarDoDocumento,
  descartarDocumento,
  cotacaoDoDocumento,
  evidenciaDoDocumento,
  documentoDoDocumento,
  atividadesDoPrograma,
} from "./entrada-actions";
import { BuscaConta } from "./busca-conta";

type Programa = { id: string; nome: string };
type Rubrica = { id: string; nome: string; programa_id: string };
type Categoria = "despesa" | "cotacao" | "evidencia" | "documento";
type AtividadePrograma = { id: string; nome: string; rubricas: { rubricaId: string; nome: string; contrapartida: boolean }[] };

export type DocumentoEntrada = {
  id: string;
  remetente_nome: string | null;
  nome_arquivo: string | null;
  caminho_arquivo: string;
  tipo_mime: string | null;
  observacao: string | null;
  created_at: string;
};
type PlanoContas = { id: string; codigo: string; conta: string; tipo: string };
export type Viagem = { id: string; label: string };
type TipoDoc = "fatura" | "comprovante_pagamento";
type DespesaAchada = { id: string; data_gasto: string; descricao: string | null; valor_total: number; comprovado: boolean; conta: string | null };

function formatBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function quando(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
const LABEL_TIPO: Record<TipoDoc, string> = { fatura: "Fatura / Nota Fiscal", comprovante_pagamento: "Comprovante de pagamento" };

export function CaixaEntrada({
  documentos,
  planoContas,
  pagadores,
  viagens,
  usoPorConta,
  programas = [],
  rubricas = [],
  podeCentelha = true,
  podeDocumentos = true,
}: {
  documentos: DocumentoEntrada[];
  planoContas: PlanoContas[];
  pagadores: string[];
  viagens: Viagem[];
  usoPorConta: Record<string, number>;
  programas?: Programa[];
  rubricas?: Rubrica[];
  podeCentelha?: boolean;
  podeDocumentos?: boolean;
}) {
  if (documentos.length === 0) return null;
  return (
    <div className="rounded-xl border border-wine/30 bg-wine-soft/40 p-5">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="font-heading text-sm font-semibold text-wine-deep">
          Caixa de entrada — documentos recebidos ({documentos.length})
        </h2>
      </div>
      <p className="mb-4 text-[11.5px] text-text-muted">
        Chegaram por compartilhamento. Diga de cada um pra onde vai: despesa, Centelha (cotação ou evidência) ou documento.
      </p>
      <div className="flex flex-col gap-3">
        {documentos.map((d) => (
          <DocumentoCard key={d.id} doc={d} planoContas={planoContas} pagadores={pagadores} viagens={viagens} usoPorConta={usoPorConta} programas={programas} rubricas={rubricas} podeCentelha={podeCentelha} podeDocumentos={podeDocumentos} />
        ))}
      </div>
    </div>
  );
}

const LABEL_CATEGORIA: Record<Categoria, string> = {
  despesa: "💰 Despesa",
  cotacao: "📑 Centelha · cotação",
  evidencia: "📎 Centelha · evidência",
  documento: "📄 Documento",
};

function DocumentoCard({ doc, planoContas, pagadores, viagens, usoPorConta, programas, rubricas, podeCentelha, podeDocumentos }: { doc: DocumentoEntrada; planoContas: PlanoContas[]; pagadores: string[]; viagens: Viagem[]; usoPorConta: Record<string, number>; programas: Programa[]; rubricas: Rubrica[]; podeCentelha: boolean; podeDocumentos: boolean }) {
  const router = useRouter();
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [tipo, setTipo] = useState<TipoDoc | null>(null);
  const [destino, setDestino] = useState<"existente" | "nova" | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const acao = (fn: () => Promise<{ error: string | null }>) =>
    start(async () => {
      setErro(null);
      const r = await fn();
      if (r.error) setErro(r.error);
      else router.refresh();
    });

  async function abrir() {
    const url = await urlDocumentoEntrada(doc.caminho_arquivo);
    if (url) window.open(url, "_blank");
  }

  const categorias: Categoria[] = [
    "despesa",
    ...(podeCentelha ? (["cotacao", "evidencia"] as Categoria[]) : []),
    ...(podeDocumentos ? (["documento"] as Categoria[]) : []),
  ];

  return (
    <div className="rounded-lg border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-[12.5px]">
          <button type="button" onClick={abrir} className="font-medium text-primary-deep underline underline-offset-2">
            {doc.nome_arquivo || "documento"}
          </button>
          <span className="ml-2 text-[11px] text-text-faint">
            {doc.remetente_nome ? `de ${doc.remetente_nome} · ` : ""}
            {quando(doc.created_at)}
          </span>
          {doc.observacao && <div className="mt-0.5 text-[11px] text-text-muted">{doc.observacao}</div>}
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (confirm("Descartar esse documento?")) acao(() => descartarDocumento(doc.id));
          }}
          className="text-[11px] text-danger disabled:opacity-50"
        >
          Descartar
        </button>
      </div>

      {/* Passo 1: categoria do destino */}
      <div className="mt-3">
        <div className="mb-1 text-[10.5px] text-text-faint">Pra onde vai?</div>
        <div className="flex flex-wrap gap-2">
          {categorias.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategoria(c);
                setTipo(null);
                setDestino(null);
                setErro(null);
              }}
              className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${
                categoria === c ? "border-wine bg-wine text-white" : "border-border text-text-muted"
              }`}
            >
              {LABEL_CATEGORIA[c]}
            </button>
          ))}
        </div>
      </div>

      {/* DESPESA */}
      {categoria === "despesa" && (
        <>
          <div className="mt-3">
            <div className="mb-1 text-[10.5px] text-text-faint">O que é?</div>
            <div className="flex flex-wrap gap-2">
              {(["fatura", "comprovante_pagamento"] as TipoDoc[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => { setTipo(t); setDestino(null); }}
                  className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${tipo === t ? "border-wine bg-wine text-white" : "border-border text-text-muted"}`}
                >
                  {LABEL_TIPO[t]}
                </button>
              ))}
            </div>
          </div>

          {tipo && (
            <div className="mt-3">
              <div className="mb-1 text-[10.5px] text-text-faint">De qual despesa?</div>
              <div className="flex flex-wrap gap-2">
                {(["existente", "nova"] as const).map((dst) => (
                  <button
                    key={dst}
                    type="button"
                    onClick={() => setDestino(dst)}
                    className={`rounded-lg border px-3 py-1.5 text-[12px] font-medium ${destino === dst ? "border-primary bg-primary-soft text-primary-deep" : "border-border text-text-muted"}`}
                  >
                    {dst === "existente" ? "Despesa que já existe" : "Nova despesa"}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tipo && destino === "existente" && (
            <AssociarExistente docId={doc.id} tipo={tipo} pending={pending} onAssociar={(despesaId, marcar) => acao(() => associarDocumento({ docId: doc.id, despesaId, tipo, marcarComprovada: marcar }))} />
          )}
          {tipo && destino === "nova" && (
            <LancarNova docId={doc.id} tipo={tipo} planoContas={planoContas} pagadores={pagadores} viagens={viagens} usoPorConta={usoPorConta} pending={pending} onLancar={(campos) => acao(() => lancarDoDocumento({ docId: doc.id, tipo, ...campos }))} />
          )}
        </>
      )}

      {/* CENTELHA — COTAÇÃO */}
      {categoria === "cotacao" && (
        <CotacaoForm programas={programas} rubricas={rubricas} pending={pending} onAnexar={(programaId, rubricaId) => acao(() => cotacaoDoDocumento({ docId: doc.id, programaId, rubricaId }))} />
      )}

      {/* CENTELHA — EVIDÊNCIA */}
      {categoria === "evidencia" && (
        <EvidenciaForm programas={programas} pending={pending} onAnexar={(campos) => acao(() => evidenciaDoDocumento({ docId: doc.id, ...campos }))} />
      )}

      {/* DOCUMENTO */}
      {categoria === "documento" && (
        <DocumentoForm pending={pending} onCriar={(nome) => acao(() => documentoDoDocumento({ docId: doc.id, nome }))} />
      )}

      {erro && <p className="mt-2 text-[11px] text-danger">{erro}</p>}
    </div>
  );
}

function CotacaoForm({ programas, rubricas, pending, onAnexar }: { programas: Programa[]; rubricas: Rubrica[]; pending: boolean; onAnexar: (programaId: string, rubricaId: string) => void }) {
  const [programaId, setProgramaId] = useState("");
  const [rubricaId, setRubricaId] = useState("");
  const rubricasDoPrograma = rubricas.filter((r) => r.programa_id === programaId);
  return (
    <div className="mt-3 rounded-lg border border-border-soft bg-bg p-3">
      <select value={programaId} onChange={(e) => { setProgramaId(e.target.value); setRubricaId(""); }} className="input mb-2 w-full">
        <option value="">Escolha o programa…</option>
        {programas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <select value={rubricaId} onChange={(e) => setRubricaId(e.target.value)} disabled={!programaId} className="input w-full disabled:opacity-50">
        <option value="">{programaId ? "Escolha a rúbrica…" : "Escolha o programa primeiro"}</option>
        {rubricasDoPrograma.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
      </select>
      <button type="button" disabled={pending || !programaId || !rubricaId} onClick={() => onAnexar(programaId, rubricaId)} className="mt-3 rounded-lg bg-wine-deep px-3 py-2 text-[12px] font-medium text-white disabled:opacity-60">
        {pending ? "…" : "Anexar como cotação"}
      </button>
    </div>
  );
}

function EvidenciaForm({ programas, pending, onAnexar }: { programas: Programa[]; pending: boolean; onAnexar: (campos: { programaId: string; atividadeId: string; rubricaId: string; dataReal: string; valor: string | null }) => void }) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [programaId, setProgramaId] = useState("");
  const [atividades, setAtividades] = useState<AtividadePrograma[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [atividadeId, setAtividadeId] = useState("");
  const [rubricaId, setRubricaId] = useState("");
  const [data, setData] = useState(hoje);
  const [valor, setValor] = useState("");

  useEffect(() => {
    if (!programaId) { setAtividades([]); return; }
    let vivo = true;
    setCarregando(true);
    setAtividades([]);
    setAtividadeId("");
    setRubricaId("");
    atividadesDoPrograma(programaId).then((as) => { if (vivo) { setAtividades(as); setCarregando(false); } });
    return () => { vivo = false; };
  }, [programaId]);

  const rubricasDaAtividade = atividades.find((a) => a.id === atividadeId)?.rubricas ?? [];

  return (
    <div className="mt-3 rounded-lg border border-border-soft bg-bg p-3">
      <select value={programaId} onChange={(e) => setProgramaId(e.target.value)} className="input mb-2 w-full">
        <option value="">Escolha o programa…</option>
        {programas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
      <select value={atividadeId} onChange={(e) => { setAtividadeId(e.target.value); setRubricaId(""); }} disabled={!programaId || carregando} className="input mb-2 w-full disabled:opacity-50">
        <option value="">{!programaId ? "Escolha o programa primeiro" : carregando ? "Carregando atividades…" : "Escolha a atividade…"}</option>
        {atividades.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
      </select>
      <select value={rubricaId} onChange={(e) => setRubricaId(e.target.value)} disabled={!atividadeId} className="input mb-2 w-full disabled:opacity-50">
        <option value="">{atividadeId ? "Escolha a rúbrica…" : "Escolha a atividade primeiro"}</option>
        {rubricasDaAtividade.map((r) => <option key={r.rubricaId} value={r.rubricaId}>{r.nome}{r.contrapartida ? " (contrapartida)" : ""}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[10.5px] text-text-faint">Data da entrega</label>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="input w-full" />
        </div>
        <div>
          <label className="mb-1 block text-[10.5px] text-text-faint">Valor (opcional)</label>
          <input type="number" step="0.01" min="0" value={valor} onChange={(e) => setValor(e.target.value)} className="input w-full" />
        </div>
      </div>
      <button type="button" disabled={pending || !programaId || !atividadeId || !rubricaId || !data} onClick={() => onAnexar({ programaId, atividadeId, rubricaId, dataReal: data, valor: valor || null })} className="mt-3 rounded-lg bg-wine-deep px-3 py-2 text-[12px] font-medium text-white disabled:opacity-60">
        {pending ? "…" : "Lançar entrega com esta evidência"}
      </button>
    </div>
  );
}

function DocumentoForm({ pending, onCriar }: { pending: boolean; onCriar: (nome: string) => void }) {
  const [nome, setNome] = useState("");
  return (
    <div className="mt-3 rounded-lg border border-border-soft bg-bg p-3">
      <label className="mb-1 block text-[10.5px] text-text-faint">Nome do documento</label>
      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Contrato fornecedor X" className="input w-full" />
      <button type="button" disabled={pending || !nome.trim()} onClick={() => onCriar(nome)} className="mt-3 rounded-lg bg-wine-deep px-3 py-2 text-[12px] font-medium text-white disabled:opacity-60">
        {pending ? "…" : "Guardar em Documentos"}
      </button>
    </div>
  );
}

function AssociarExistente({
  tipo,
  pending,
  onAssociar,
}: {
  docId: string;
  tipo: TipoDoc;
  pending: boolean;
  onAssociar: (despesaId: string, marcarComprovada: boolean) => void;
}) {
  const [termo, setTermo] = useState("");
  const [lista, setLista] = useState<DespesaAchada[]>([]);
  const [escolhida, setEscolhida] = useState<DespesaAchada | null>(null);
  const [marcar, setMarcar] = useState(true);
  const [buscando, startBusca] = useTransition();

  function buscar() {
    startBusca(async () => setLista(await buscarDespesasPorDescricao(termo)));
  }

  return (
    <div className="mt-3 rounded-lg border border-border-soft bg-bg p-3">
      <div className="flex gap-2">
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), buscar())}
          placeholder="Descrição / fornecedor"
          className="input flex-1"
        />
        <button type="button" onClick={buscar} disabled={buscando} className="rounded-lg border border-border px-3 py-2 text-[12px] font-medium text-primary-deep disabled:opacity-50">
          {buscando ? "…" : "Buscar"}
        </button>
      </div>

      {lista.length > 0 && (
        <div className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto">
          {lista.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setEscolhida(d)}
              className={`rounded-md border px-3 py-2 text-left text-[12px] ${escolhida?.id === d.id ? "border-primary bg-primary-soft" : "border-border-soft bg-surface"}`}
            >
              <div className="font-medium">{d.descricao || d.conta || "despesa"}</div>
              <div className="text-[10.5px] text-text-faint">
                {new Date(d.data_gasto + "T00:00:00").toLocaleDateString("pt-BR")} · {formatBRL(d.valor_total)}
                {d.conta ? ` · ${d.conta}` : ""} · {d.comprovado ? "comprovada" : "pendente"}
              </div>
            </button>
          ))}
        </div>
      )}
      {!buscando && termo && lista.length === 0 && <p className="mt-2 text-[11px] text-text-faint">Nada encontrado — ajuste a descrição.</p>}

      {escolhida && (
        <div className="mt-3 border-t border-border-soft pt-3">
          {tipo === "comprovante_pagamento" && (
            <label className="mb-2 flex items-center gap-1.5 text-[11.5px]">
              <input type="checkbox" checked={marcar} onChange={(e) => setMarcar(e.target.checked)} className="h-3.5 w-3.5 rounded border-border" />
              Marcar a despesa como comprovada
            </label>
          )}
          <button
            type="button"
            disabled={pending}
            onClick={() => onAssociar(escolhida.id, marcar)}
            className="rounded-lg bg-wine-deep px-3 py-2 text-[12px] font-medium text-white disabled:opacity-60"
          >
            {pending ? "…" : `Anexar ${tipo === "fatura" ? "fatura/NF" : "comprovante"} a essa despesa`}
          </button>
        </div>
      )}
    </div>
  );
}

function LancarNova({
  docId,
  tipo,
  planoContas,
  pagadores,
  viagens,
  usoPorConta,
  pending,
  onLancar,
}: {
  docId: string;
  tipo: TipoDoc;
  planoContas: PlanoContas[];
  pagadores: string[];
  viagens: Viagem[];
  usoPorConta: Record<string, number>;
  pending: boolean;
  onLancar: (campos: {
    data_gasto: string;
    plano_contas_id: string;
    valor_total: number;
    descricao: string | null;
    pagador: string | null;
    viagem_id: string | null;
    dividir: boolean;
  }) => void;
}) {
  const hoje = new Date().toISOString().slice(0, 10);
  const [lendo, setLendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [data, setData] = useState(hoje);
  const [conta, setConta] = useState<{ id: string; nome: string } | null>(null);
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [pagador, setPagador] = useState("");
  const [viagemId, setViagemId] = useState("");
  const [dividir, setDividir] = useState(false);

  async function lerIA() {
    setLendo(true);
    setAviso(null);
    const r = await lerDocumentoEntrada(docId);
    setLendo(false);
    if (r.error || !r.nota) {
      setAviso(r.error ?? "Não consegui ler sozinha — preencha os campos abaixo.");
      return;
    }
    const n = r.nota;
    if (n.data) setData(n.data);
    if (n.valor != null) setValor(String(n.valor));
    if (n.descricao || n.fornecedor) setDescricao(n.descricao || n.fornecedor || "");
    if (n.conta_codigo) {
      const c = planoContas.find((p) => p.codigo === n.conta_codigo);
      if (c) setConta({ id: c.id, nome: c.conta });
    }
  }

  // A IA lê o documento sozinha assim que a tela abre (igual ao lançamento normal, que lê ao anexar),
  // pra já adiantar data, valor, descrição e categoria — sem a sócia precisar tocar em nada.
  useEffect(() => {
    lerIA();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-3 rounded-lg border border-border-soft bg-bg p-3">
      <button type="button" onClick={lerIA} disabled={lendo} className="mb-2 rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-primary-deep disabled:opacity-50">
        {lendo ? "Lendo o documento com IA…" : "Ler de novo com IA"}
      </button>
      {aviso && <p className="mb-2 text-[11px] text-danger">{aviso}</p>}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[10.5px] text-text-faint">Data</label>
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="input w-full" />
        </div>
        <div>
          <label className="mb-1 block text-[10.5px] text-text-faint">Valor</label>
          <input type="number" step="0.01" min="0" value={valor} onChange={(e) => setValor(e.target.value)} className="input w-full" />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-[10.5px] text-text-faint">Categoria</label>
          <BuscaConta
            key={conta?.id ?? "vazio"}
            planoContas={planoContas}
            usoPorConta={usoPorConta}
            inicial={conta ? { id: conta.id, conta: conta.nome } : null}
            onChange={(sel) => setConta(sel ? { id: sel.id, nome: sel.conta } : null)}
          />
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-[10.5px] text-text-faint">Descrição</label>
          <input value={descricao} onChange={(e) => setDescricao(e.target.value)} className="input w-full" />
        </div>
        <div>
          <label className="mb-1 block text-[10.5px] text-text-faint">Pagador</label>
          <select value={pagador} onChange={(e) => setPagador(e.target.value)} className="input w-full">
            <option value="">—</option>
            {pagadores.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
            <option value="Empresa">Empresa</option>
          </select>
        </div>
        <div className="col-span-2">
          <label className="mb-1 block text-[10.5px] text-text-faint">Viagem (opcional)</label>
          <select value={viagemId} onChange={(e) => setViagemId(e.target.value)} className="input w-full">
            <option value="">Nenhuma</option>
            {viagens.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <p className="mt-0.5 text-[10px] text-text-faint">Vincula o gasto à viagem — ele conta no total dela.</p>
        </div>
        {pagador && pagador !== "Empresa" && (
          <label className="col-span-2 flex items-center gap-1.5 text-[11.5px]">
            <input type="checkbox" checked={dividir} onChange={(e) => setDividir(e.target.checked)} className="h-3.5 w-3.5 rounded border-border" />
            Dividir meio a meio com a sócia
          </label>
        )}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => onLancar({ data_gasto: data, plano_contas_id: conta?.id ?? "", valor_total: Number(valor) || 0, descricao: descricao.trim() || null, pagador: pagador || null, viagem_id: viagemId || null, dividir })}
        className="mt-3 rounded-lg bg-wine-deep px-3 py-2 text-[12px] font-medium text-white disabled:opacity-60"
      >
        {pending ? "…" : `Lançar como nova despesa (${tipo === "fatura" ? "fatura/NF" : "comprovante"})`}
      </button>
    </div>
  );
}

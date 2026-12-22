"use client";

import { useState } from "react";

/** Campo numérico que aceita vírgula e só devolve o número quando ele é válido. */
export function CampoNumero({
  valor,
  onChange,
  passo,
  largura = "w-24",
  sufixo,
  prefixo,
}: {
  valor: number;
  onChange: (v: number) => void;
  passo?: number;
  largura?: string;
  sufixo?: string;
  prefixo?: string;
}) {
  // Enquanto o campo está em edição, guarda o texto digitado (ex.: "12," no meio da digitação);
  // fora dela, mostra sempre o valor atual vindo de fora.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = rascunho ?? formatar(valor);
  const setTexto = (t: string) => setRascunho(t);
  return (
    <span className="inline-flex items-center gap-1">
      {prefixo && <span className="text-[11px] text-text-muted">{prefixo}</span>}
      <input
        inputMode="decimal"
        step={passo}
        className={`input !py-1.5 text-right ${largura}`}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = parse(e.target.value);
          if (n !== null) onChange(n);
        }}
        onBlur={() => setRascunho(null)}
      />
      {sufixo && <span className="text-[11px] text-text-muted">{sufixo}</span>}
    </span>
  );
}

/** Percentual exibido como 5 (%) e guardado como 0,05. */
export function CampoPct({ valor, onChange, largura = "w-20" }: { valor: number; onChange: (v: number) => void; largura?: string }) {
  return <CampoNumero valor={Math.round(valor * 10000) / 100} onChange={(v) => onChange(v / 100)} largura={largura} sufixo="%" />;
}

/** Percentual que pode ficar vazio (null): mostra o `vazio` como dica enquanto não há valor. */
export function CampoPctOpcional({
  valor,
  onChange,
  vazio,
  largura = "w-20",
}: {
  valor: number | null;
  onChange: (v: number | null) => void;
  vazio?: string;
  largura?: string;
}) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  const texto = rascunho ?? (valor == null ? "" : formatar(Math.round(valor * 10000) / 100));
  return (
    <span className="inline-flex items-center gap-1">
      <input
        inputMode="decimal"
        placeholder={vazio}
        className={`input !py-1.5 text-right ${largura}`}
        value={texto}
        onChange={(e) => {
          setRascunho(e.target.value);
          if (e.target.value.trim() === "") return onChange(null);
          const n = parse(e.target.value);
          if (n !== null) onChange(n / 100);
        }}
        onBlur={() => setRascunho(null)}
      />
      <span className="text-[11px] text-text-muted">%</span>
    </span>
  );
}

function formatar(v: number): string {
  if (!Number.isFinite(v)) return "";
  return String(Math.round(v * 100) / 100).replace(".", ",");
}

function parse(t: string): number | null {
  const limpo = t.trim().replace(/\./g, "").replace(",", ".");
  if (limpo === "" || limpo === "-") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

export function CampoMes({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  return <input type="month" className="input !py-1.5 w-[150px]" value={valor} onChange={(e) => e.target.value && onChange(e.target.value)} />;
}

/** Seção que vem fechada, com um resumo na linha; o conteúdo só é montado quando ela abre. */
export function SecaoFechada({ titulo, resumo, ajuda, children }: { titulo: string; resumo?: string; ajuda?: string; children: React.ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <section className="mb-3 rounded-xl border border-border bg-surface">
      <button type="button" aria-expanded={aberta} onClick={() => setAberta((x) => !x)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left">
        <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border border-primary-fill text-[12px] leading-none text-primary-deep">
          {aberta ? "−" : "+"}
        </span>
        <span className="shrink-0 font-heading text-[15px] font-semibold">{titulo}</span>
        {resumo && <span className="min-w-0 truncate text-[12px] text-text-muted">{resumo}</span>}
      </button>
      {aberta && (
        <div className="border-t border-border-soft px-5 pb-5 pt-3">
          {ajuda && <p className="mb-3 text-[12px] text-text-muted">{ajuda}</p>}
          {children}
        </div>
      )}
    </section>
  );
}

export function Secao({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <section className="mb-5 rounded-xl border border-border bg-surface p-5">
      <h2 className="font-heading text-[15px] font-semibold">{titulo}</h2>
      {ajuda && <p className="mt-1 text-[12px] text-text-muted">{ajuda}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function EtiquetaOrigem({ origem }: { origem: "atual" | "premissa" | "lacuna" }) {
  const map = {
    atual: { t: "dado atual", c: "bg-success-soft text-success" },
    premissa: { t: "premissa", c: "bg-cream text-cream-deep" },
    lacuna: { t: "lacuna", c: "bg-danger-soft text-danger" },
  } as const;
  const m = map[origem] ?? map.atual;
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${m.c}`}>{m.t}</span>;
}

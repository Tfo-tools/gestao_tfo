"use client";

import Link from "next/link";

export function PdfAcoes({ rodadaId }: { rodadaId: string }) {
  return (
    <div data-nao-imprime className="mb-4 flex flex-wrap items-center gap-3">
      <Link href={`/valuation/${rodadaId}`} className="text-[12.5px] text-text-muted">
        ← Voltar para a rodada
      </Link>
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-primary px-3.5 py-2 text-[12px] font-medium text-white"
      >
        Baixar PDF
      </button>
      <span className="text-[11px] text-text-faint">
        Na janela de impressão, escolha “Salvar como PDF”.
      </span>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { excluirRodada } from "./actions";

/** Botão de excluir uma rodada na lista, com confirmação inline (sem depender de window.confirm). */
export function RodadaAcoes({ id }: { id: string }) {
  const [confirmar, setConfirmar] = useState(false);
  const [pendente, startTransition] = useTransition();

  if (!confirmar) {
    return (
      <button
        type="button"
        onClick={() => setConfirmar(true)}
        className="rounded-lg border border-border px-2.5 py-1 text-[11.5px] font-medium text-error"
      >
        Excluir
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-[11.5px]">
      <button
        type="button"
        disabled={pendente}
        onClick={() => startTransition(() => excluirRodada(id))}
        className="rounded-lg bg-error px-2.5 py-1 font-medium text-white disabled:opacity-60"
      >
        {pendente ? "Excluindo…" : "Confirmar"}
      </button>
      <button type="button" onClick={() => setConfirmar(false)} className="text-text-muted">
        não
      </button>
    </span>
  );
}

import { rotuloMes } from "@/lib/plano-mestre";

const fmtBrl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function brl(v: number): string {
  return fmtBrl.format(Math.round(v));
}

export function num(v: number): string {
  return fmtNum.format(v);
}

export function pct(v: number, casas = 0): string {
  return `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: casas })}%`;
}

export function rotuloMesIso(mes: string): string {
  return rotuloMes(mes.slice(0, 7));
}

import { createClient } from "@/lib/supabase/server";
import { NovoProgramaForm } from "./novo-programa-form";
import { ProgramaCard } from "./programa-card";

export default async function FomentoPage() {
  const supabase = await createClient();

  const [{ data: programas }, { data: parcelas }, { data: cenarios }, { data: vinculos }, { data: reavaliacoes }, { data: planos }] = await Promise.all([
    supabase.from("programas_investimento").select("*").order("created_at"),
    supabase.from("parcelas_investimento").select("*").order("numero_parcela"),
    supabase.from("cenarios").select("id, nome").order("created_at"),
    supabase.from("cenario_programas").select("cenario_id, programa_id"),
    supabase.from("reavaliacoes_valuation").select("*").order("data_referencia"),
    supabase.from("pm_planos").select("id, nome, is_base, premissas").order("created_at"),
  ]);

  // Planos (Planos > Cenários) que incluem cada programa, e as fases de maturidade do plano base.
  type PremissasLeves = { programas?: { programa_id?: string | null }[]; maturidade?: { fases?: { nome: string }[] } };
  const planosByPrograma = new Map<string, { id: string; nome: string; is_base: boolean }[]>();
  for (const pl of planos ?? []) {
    const pr = (pl.premissas ?? {}) as PremissasLeves;
    for (const x of pr.programas ?? []) {
      if (!x.programa_id) continue;
      const atual = planosByPrograma.get(x.programa_id) ?? [];
      atual.push({ id: pl.id, nome: pl.nome, is_base: pl.is_base });
      planosByPrograma.set(x.programa_id, atual);
    }
  }
  const base = (planos ?? []).find((pl) => pl.is_base);
  const fasesBase = ((base?.premissas ?? {}) as PremissasLeves).maturidade?.fases?.map((f) => f.nome);
  const fasesMaturidade = fasesBase?.length ? fasesBase : ["Validação", "Operação", "Tração", "Escala"];

  const parcelasByPrograma = new Map<string, typeof parcelas>();
  for (const p of parcelas ?? []) {
    const atual = parcelasByPrograma.get(p.programa_id) ?? [];
    atual.push(p);
    parcelasByPrograma.set(p.programa_id, atual);
  }

  const reavaliacoesByPrograma = new Map<string, typeof reavaliacoes>();
  for (const r of reavaliacoes ?? []) {
    const atual = reavaliacoesByPrograma.get(r.programa_id) ?? [];
    atual.push(r);
    reavaliacoesByPrograma.set(r.programa_id, atual);
  }

  const vinculosByPrograma = new Map<string, string[]>();
  for (const v of vinculos ?? []) {
    const atual = vinculosByPrograma.get(v.programa_id) ?? [];
    atual.push(v.cenario_id);
    vinculosByPrograma.set(v.programa_id, atual);
  }

  return (
    <div>
      <div className="mb-7">
        <h1 className="font-heading text-[22px] font-semibold">Captações: fomentos e investimentos</h1>
        <p className="mt-1 text-[13px] text-text-muted">
          Cadastre cada edital, aceleradora ou investidor com as regras dele. O sistema gera o plano do programa a partir do plano
          base. Aprovado, o programa segue para a prestação de contas.
        </p>
      </div>

      <div className="mb-6">
        <NovoProgramaForm />
      </div>

      <div className="flex flex-col gap-2.5">
        {(programas ?? []).map((p) => (
          <ProgramaCard
            key={p.id}
            programa={p}
            parcelas={parcelasByPrograma.get(p.id) ?? []}
            cenarios={cenarios ?? []}
            cenariosVinculados={vinculosByPrograma.get(p.id) ?? []}
            reavaliacoes={reavaliacoesByPrograma.get(p.id) ?? []}
            planosDoPrograma={planosByPrograma.get(p.id) ?? []}
            fasesMaturidade={fasesMaturidade}
          />
        ))}
        {(programas ?? []).length === 0 && (
          <p className="text-[13px] text-text-muted">Nenhum programa cadastrado ainda.</p>
        )}
      </div>
    </div>
  );
}

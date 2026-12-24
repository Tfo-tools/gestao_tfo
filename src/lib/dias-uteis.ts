/**
 * Dias úteis e feriados — usado para antecipar tarefas no resumo da manhã: uma tarefa passa a
 * aparecer a partir de N dias úteis antes do prazo, pulando sábado, domingo e feriado, para não
 * atrasar por fim de semana ou ponte.
 *
 * Os feriados NACIONAIS são calculados (fixos + móveis, a partir da Páscoa). Os ESTADUAIS (ES) e
 * MUNICIPAIS (Vitória) entram em FERIADOS_EXTRA — a lista está vazia por padrão; acrescente as datas
 * que a TFO observa no formato "AAAA-MM-DD". A parte de datas é pura (sem banco) pra ser testável.
 *
 * Datas em UTC puro (AAAA-MM-DD), pra não tropeçar em fuso nem em horário de verão.
 */

const paraData = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const paraIso = (d: Date) => d.toISOString().slice(0, 10);
const somarDias = (iso: string, n: number) => {
  const d = paraData(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return paraIso(d);
};

/** Domingo de Páscoa do ano (algoritmo de Meeus/Butcher, calendário gregoriano). */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31); // 3 = março, 4 = abril
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Feriados nacionais do ano (fixos + móveis). Carnaval (segunda e terça) e Corpus Christi são
 * pontos facultativos, não feriados legais — mas a TFO não trabalha nesses dias, então contam como
 * não-úteis aqui. Ajuste a lista se a equipe passar a trabalhar em algum deles.
 */
export function feriadosNacionais(ano: number): string[] {
  const p = pascoa(ano);
  return [
    `${ano}-01-01`, // Confraternização Universal
    somarDias(p, -48), // Carnaval — segunda (facultativo)
    somarDias(p, -47), // Carnaval — terça (facultativo)
    somarDias(p, -2), // Sexta-feira Santa
    `${ano}-04-21`, // Tiradentes
    `${ano}-05-01`, // Dia do Trabalho
    somarDias(p, 60), // Corpus Christi (facultativo)
    `${ano}-09-07`, // Independência
    `${ano}-10-12`, // Nossa Senhora Aparecida
    `${ano}-11-02`, // Finados
    `${ano}-11-15`, // Proclamação da República
    `${ano}-11-20`, // Consciência Negra (feriado nacional desde 2024)
    `${ano}-12-25`, // Natal
  ];
}

/**
 * Feriados estaduais (ES) e municipais (Vitória) que a TFO observa. Vazio por padrão — acrescente
 * as datas no formato "AAAA-MM-DD" conforme o calendário do estado/prefeitura (ex.: aniversário de
 * Vitória em 08/09, Nossa Senhora da Penha). Datas fixas podem ser repetidas por ano.
 */
export const FERIADOS_EXTRA: string[] = [];

/** Conjunto de feriados (nacionais calculados + FERIADOS_EXTRA) para os anos pedidos. */
export function conjuntoFeriados(anos: number[]): Set<string> {
  const s = new Set<string>(FERIADOS_EXTRA);
  for (const ano of anos) for (const f of feriadosNacionais(ano)) s.add(f);
  return s;
}

export function ehFimDeSemana(iso: string): boolean {
  const dow = paraData(iso).getUTCDay();
  return dow === 0 || dow === 6;
}

export function ehDiaUtil(iso: string, feriados: Set<string>): boolean {
  return !ehFimDeSemana(iso) && !feriados.has(iso);
}

/**
 * Quantos dias úteis existem DEPOIS de `de` até `ate` (inclusive `ate`). Devolve 0 quando `ate` é
 * igual ou anterior a `de` — então uma tarefa com prazo hoje ou atrasada conta como 0 e sempre cabe
 * na janela de antecedência.
 */
export function diasUteisAte(de: string, ate: string, feriados: Set<string>): number {
  if (ate <= de) return 0;
  let n = 0;
  for (let d = somarDias(de, 1); d <= ate; d = somarDias(d, 1)) if (ehDiaUtil(d, feriados)) n++;
  return n;
}

/** Os anos que uma janela a partir de `hoje` pode tocar (hoje e o ano seguinte), pra montar os feriados. */
export function anosDaJanela(hoje: string): number[] {
  const ano = Number(hoje.slice(0, 4));
  return [ano, ano + 1];
}

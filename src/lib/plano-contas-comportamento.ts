import type { Comportamento, Direcionador } from "@/lib/plano-mestre";

/**
 * Como cada conta do plano de contas se comporta em relação ao faturamento — leitura da Zuzu
 * (09/12/2026), para orientar a regra de cada linha. É sugestão: a regra gravada é que vale.
 */
export type Sugestao = { comportamento: Comportamento; base?: Direcionador; leitura: string };

export const COMPORTAMENTO_POR_CONTA: Record<string, Sugestao> = {
  // CSP — custo do serviço prestado
  "1.1.1": { comportamento: "escala", base: "clientes_ativos", leitura: "Sobe em degraus com o número de marcas na base (capacidade de servidor e banco)." },
  "1.1.2": { comportamento: "unitario", base: "clientes_ativos", leitura: "Uso de IA e APIs cresce com cada cliente ativo." },
  "1.1.3": { comportamento: "unitario", base: "clientes_ativos", leitura: "Horas de CS por cliente; vira capacidade (pessoas) quando passa de uma pessoa." },
  "1.1.4": { comportamento: "escala", base: "clientes_ativos", leitura: "Licença por agente de atendimento: degraus conforme a base cresce." },
  "1.1.5": { comportamento: "percentual", base: "receita", leitura: "Taxa sobre cada cobrança: proporcional à receita." },
  "1.1.6": { comportamento: "unitario", base: "horas_consultoria", leitura: "Equipe da implantação: custo por hora de consultoria entregue." },
  // Vendas e marketing
  "2.1.1": { comportamento: "percentual", base: "receita", leitura: "Mídia acompanha a meta de vendas; costuma ser % da receita ou custo por venda nova." },
  "2.1.2": { comportamento: "fixo", leitura: "Contrato mensal com agência; muda por decisão, não pelo volume." },
  "2.1.3.1": { comportamento: "fixo", leitura: "Retainer mensal de conteúdo." },
  "2.1.3.2": { comportamento: "cronograma", leitura: "Campanhas pontuais em meses definidos." },
  "2.1.4": { comportamento: "capacidade", base: "clientes_novos", leitura: "Vendedores pela produtividade: vendas por mês que cada um fecha." },
  "2.1.5": { comportamento: "percentual", base: "receita_consultoria", leitura: "Comissão sobre o que foi vendido (consultoria fechada)." },
  "2.1.6": { comportamento: "escala", base: "clientes_novos", leitura: "Ferramentas comerciais: licença por usuário, sobe com o time de vendas." },
  "2.1.7": { comportamento: "percentual", base: "receita", leitura: "Comissão de parceiros sobre a receita que eles trazem." },
  "2.1.8": { comportamento: "cronograma", leitura: "Feiras em datas fixas no ano." },
  "2.1.9": { comportamento: "fixo", leitura: "Fee mensal de assessoria." },
  // P&D
  "2.2.1": { comportamento: "capacidade", base: "clientes_ativos", leitura: "Time de produto cresce em degraus com a base e o roadmap." },
  "2.2.2": { comportamento: "fixo", leitura: "Licenças por pessoa do time; muda quando entra gente." },
  "2.2.3": { comportamento: "cronograma", leitura: "Projetos novos com data e orçamento próprios." },
  "2.2.4": { comportamento: "cronograma", leitura: "Lotes de desenvolvimento contratados por entrega." },
  "2.2.5": { comportamento: "escala", base: "clientes_ativos", leitura: "Ambientes de teste crescem pouco, em degraus." },
  "2.2.6": { comportamento: "cronograma", leitura: "Pesquisas pontuais." },
  "2.2.7": { comportamento: "cronograma", leitura: "Registros com data; renovações a cada 10 anos." },
  // G&A
  "2.3.1": { comportamento: "fator_r", leitura: "Pró-labore e equipe administrativa; pró-labore calibrado para manter o Fator R em 28%." },
  "2.3.2": { comportamento: "escala", base: "receita", leitura: "Demanda jurídica cresce com contratos e receita, em degraus." },
  "2.3.2.1": { comportamento: "cronograma", leitura: "Taxas do INPI em datas definidas." },
  "2.3.3": { comportamento: "escala", base: "receita", leitura: "Contador cobra por faixa de faturamento e de notas emitidas." },
  "2.3.4": { comportamento: "fixo", leitura: "Espaço e escritório: fixo até mudar de estrutura." },
  "2.3.4.1": { comportamento: "fixo", leitura: "Mensalidade de incubadora ou aceleradora." },
  "2.3.5": { comportamento: "cronograma", leitura: "Taxas e alvarás com data." },
  "2.3.5.1": { comportamento: "fixo", leitura: "Anuidades e mensalidades de associações." },
  "2.3.6": { comportamento: "escala", base: "clientes_ativos", leitura: "Software por usuário: sobe quando o time cresce." },
  "2.3.7": { comportamento: "unitario", base: "clientes_novos", leitura: "Deslocamento cresce com visitas comerciais e implantações." },
  "2.3.8": { comportamento: "unitario", base: "clientes_implantacao", leitura: "Viagens de implantação por cliente." },
  "2.3.9": { comportamento: "fixo", leitura: "Apólices anuais." },
  "2.3.10": { comportamento: "fixo", leitura: "Planos por pessoa." },
  "2.3.11": { comportamento: "cronograma", leitura: "Consultorias pontuais." },
  "2.3.12": { comportamento: "fixo", leitura: "Reserva de caixa: decisão de política financeira." },
  // Marca
  "2.4.1": { comportamento: "cronograma", leitura: "Projetos de marca com data." },
  "2.4.2": { comportamento: "cronograma", leitura: "Produções pontuais." },
  "2.4.3": { comportamento: "cronograma", leitura: "Eventos com data." },
  "2.4.4": { comportamento: "fixo", leitura: "Site: manutenção mensal." },
  "2.4.5": { comportamento: "cronograma", leitura: "Materiais pontuais." },
  "2.4.6": { comportamento: "cronograma", leitura: "Lançamentos pontuais." },
  "2.4.7": { comportamento: "cronograma", leitura: "Deslocamentos de eventos." },
  "2.4.8": { comportamento: "fixo", leitura: "Fee mensal de assessoria." },
};

export function sugestaoDaConta(codigo: string): Sugestao | null {
  if (COMPORTAMENTO_POR_CONTA[codigo]) return COMPORTAMENTO_POR_CONTA[codigo];
  // Subcontas herdam da conta-mãe (ex.: 2.4.2.1 → 2.4.2).
  const partes = codigo.split(".");
  while (partes.length > 2) {
    partes.pop();
    const pai = partes.join(".");
    if (COMPORTAMENTO_POR_CONTA[pai]) return COMPORTAMENTO_POR_CONTA[pai];
  }
  return null;
}

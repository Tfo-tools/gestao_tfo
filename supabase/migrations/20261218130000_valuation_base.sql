-- Valuation — base do modelo de EMPRESA (fase 1)
--
-- Hoje o valuation vive preso a cada programa de investimento (programas_investimento.valuation_pre/post_money,
-- valuation_estimativas.programa_id, reavaliacoes_valuation.programa_id) e o retorno do investidor lê esses campos.
-- A nova tela de Valuation é de NÍVEL EMPRESA: uma rodada por estágio (Pre-Seed → Growth), com vários métodos
-- (triangulação + Football Field). Para NÃO quebrar o retorno do investidor, uma rodada pode ser "aplicada" a um
-- programa pela ponte programas_investimento.valuation_rodada_id (fase 2). Esta migração só cria a fundação.

-- ── Rodada de valuation (nível empresa, por data e estágio) ────────────────────────────────────
create table if not exists valuation_rodadas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  estagio text not null check (estagio in ('pre_seed','seed','early','growth')),
  data_referencia date not null default current_date,
  -- qual cenário do plano alimenta os métodos quantitativos (ARR, receita, burn). Nulo = escolher na tela.
  cenario_id uuid references cenarios(id) on delete set null,
  -- resultado consolidado (Football Field), gravado quando a rodada é calculada
  faixa_min numeric,
  faixa_max numeric,
  valor_sintetico numeric,
  status text not null default 'rascunho' check (status in ('rascunho','final')),
  observacoes text,
  criado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Resultado de um método dentro de uma rodada ───────────────────────────────────────────────
create table if not exists valuation_metodos (
  id uuid primary key default gen_random_uuid(),
  rodada_id uuid not null references valuation_rodadas(id) on delete cascade,
  metodo text not null check (metodo in (
    'berkus','scorecard','rfs','cost_duplicate','reputacao',
    'vcm','first_chicago','dcf','real_options','monte_carlo'
  )),
  entradas jsonb not null default '{}'::jsonb, -- notas/scores/inputs do método
  valor numeric,                               -- pré-money produzido pelo método
  peso numeric not null default 1,             -- peso na triangulação
  incluir boolean not null default true,       -- entra no Football Field?
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rodada_id, metodo)
);

-- ── Cadastro de premissas / benchmarks (editável, com fonte e data) ───────────────────────────
-- Mesmo padrão do cadastro de taxas de pagamento: uma fonte só, editável na tela, visível na apresentação.
create table if not exists valuation_premissas (
  id uuid primary key default gen_random_uuid(),
  grupo text not null,                 -- ex: mediana_pre_money, multiplo_saida, taxa_retorno_alvo, escala_berkus, escala_scorecard, escala_rfs
  estagio text not null default 'todos', -- 'todos' quando não é específico de estágio
  chave text not null,
  valor numeric not null,
  unidade text not null check (unidade in ('brl','pct','mult','num')),
  fonte text,
  fonte_data date,
  observacoes text,
  ativo boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (grupo, estagio, chave)
);

-- ── Ponte não-destrutiva: aplicar uma rodada a um programa de investimento ─────────────────────
alter table programas_investimento
  add column if not exists valuation_rodada_id uuid references valuation_rodadas(id) on delete set null;

-- ── RLS (mesmo padrão do app: acesso do time via is_authorized()) ──────────────────────────────
alter table valuation_rodadas enable row level security;
alter table valuation_metodos enable row level security;
alter table valuation_premissas enable row level security;

drop policy if exists "team access" on valuation_rodadas;
drop policy if exists "team access" on valuation_metodos;
drop policy if exists "team access" on valuation_premissas;
create policy "team access" on valuation_rodadas for all using (is_authorized()) with check (is_authorized());
create policy "team access" on valuation_metodos for all using (is_authorized()) with check (is_authorized());
create policy "team access" on valuation_premissas for all using (is_authorized()) with check (is_authorized());

create index if not exists idx_valuation_metodos_rodada on valuation_metodos (rodada_id);
create index if not exists idx_valuation_premissas_grupo on valuation_premissas (grupo, estagio);

-- ── Seed de premissas ──────────────────────────────────────────────────────────────────────────
-- Todo número de MERCADO entra como valor editável, com fonte e data, e marcado [a validar] quando ainda
-- precisa de confirmação de uma sócia. Número da TFO (ARR, receita) NUNCA é semeado aqui: vem do plano.

-- Escala do Método Berkus (espelha as constantes já usadas no app em src/lib/valuation-berkus.ts)
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('escala_berkus','todos','valor_maximo_pilar',500000,'brl','Berkus, D. (2016), The Berkus Method','2016-01-01','Teto por pilar. Guia usa US$500k; app adota R$500k. [a validar para a realidade BR]'),
  ('escala_berkus','todos','teto',2500000,'brl','Berkus, D. (2016), The Berkus Method','2016-01-01','Teto do pré-money no estágio inicial. [a validar para a realidade BR]')
on conflict (grupo, estagio, chave) do nothing;

-- Pesos do Método Scorecard (Bill Payne)
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('escala_scorecard','todos','equipe',0.30,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Força da equipe de gestão'),
  ('escala_scorecard','todos','tam',0.25,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Tamanho da oportunidade (TAM)'),
  ('escala_scorecard','todos','produto',0.15,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Produto e tecnologia'),
  ('escala_scorecard','todos','competitivo',0.10,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Ambiente competitivo'),
  ('escala_scorecard','todos','marketing_vendas',0.10,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Marketing, vendas e parcerias'),
  ('escala_scorecard','todos','aportes',0.05,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Necessidade de aportes adicionais'),
  ('escala_scorecard','todos','outros',0.05,'pct','Payne, B. (2011), Scorecard Valuation Methodology / ACA','2011-01-01','Outros fatores (regulatório, reputação)')
on conflict (grupo, estagio, chave) do nothing;

-- Ajustes do Risk Factor Summation (Likert de 5 pontos), em R$ pela mesma convenção do Berkus do app
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('escala_rfs','todos','muito_favoravel',500000,'brl','Ohio TechAngels / Payne (2011), Risk Factor Summation','2011-01-01','Risco muito baixo. Escala em R$ adaptada da convenção do app. [a validar para a realidade BR]'),
  ('escala_rfs','todos','favoravel',250000,'brl','Ohio TechAngels / Payne (2011), Risk Factor Summation','2011-01-01','Risco baixo. [a validar para a realidade BR]'),
  ('escala_rfs','todos','neutro',0,'brl','Ohio TechAngels / Payne (2011), Risk Factor Summation','2011-01-01','Risco médio'),
  ('escala_rfs','todos','desfavoravel',-250000,'brl','Ohio TechAngels / Payne (2011), Risk Factor Summation','2011-01-01','Risco alto. [a validar para a realidade BR]'),
  ('escala_rfs','todos','muito_desfavoravel',-500000,'brl','Ohio TechAngels / Payne (2011), Risk Factor Summation','2011-01-01','Risco muito alto. [a validar para a realidade BR]')
on conflict (grupo, estagio, chave) do nothing;

-- Taxa de retorno alvo por estágio (hurdle rate do VCM/First Chicago)
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('taxa_retorno_alvo','pre_seed','min',0.50,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Faixa típica a.a.'),
  ('taxa_retorno_alvo','pre_seed','max',0.70,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Faixa típica a.a.'),
  ('taxa_retorno_alvo','seed','min',0.50,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Faixa típica a.a.'),
  ('taxa_retorno_alvo','seed','max',0.70,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Faixa típica a.a.'),
  ('taxa_retorno_alvo','early','min',0.35,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Séries A/B: 35%–60% a.a.'),
  ('taxa_retorno_alvo','early','max',0.60,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Séries A/B: 35%–60% a.a.'),
  ('taxa_retorno_alvo','growth','min',0.25,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Bridge/Pré-IPO: 25%–35% a.a.'),
  ('taxa_retorno_alvo','growth','max',0.35,'pct','Damodaran (2009); Sahlman (1987)','2009-01-01','Bridge/Pré-IPO: 25%–35% a.a.')
on conflict (grupo, estagio, chave) do nothing;

-- Múltiplos de saída do setor (VCM / First Chicago / múltiplos de mercado)
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('multiplo_saida','todos','ev_receita_min',3,'mult','Manual de Treinamento da Banca Avaliadora de VC (B2B SaaS) — material TFO','2026-01-01','EV/Receita (ARR). Cruzar com Damodaran (múltiplos por setor). [a validar]'),
  ('multiplo_saida','todos','ev_receita_max',8,'mult','Manual de Treinamento da Banca Avaliadora de VC (B2B SaaS) — material TFO','2026-01-01','EV/Receita (ARR). [a validar]'),
  ('multiplo_saida','todos','ev_ebitda_min',8,'mult','Manual de Treinamento da Banca Avaliadora de VC (B2B SaaS) — material TFO','2026-01-01','EV/EBITDA. [a validar]'),
  ('multiplo_saida','todos','ev_ebitda_max',15,'mult','Manual de Treinamento da Banca Avaliadora de VC (B2B SaaS) — material TFO','2026-01-01','EV/EBITDA. [a validar]')
on conflict (grupo, estagio, chave) do nothing;

-- Mediana regional de pré-money por estágio (dado de MERCADO — exige validação com fonte BR)
insert into valuation_premissas (grupo, estagio, chave, valor, unidade, fonte, fonte_data, observacoes) values
  ('mediana_pre_money','pre_seed','mediana',3000000,'brl','Guia Valuation de Startups (material TFO), exemplo ilustrativo','2026-12-01','[A VALIDAR com fonte de mercado BR] — número do guia, em US$ convertido para R$ aprox.'),
  ('mediana_pre_money','seed','mediana',8000000,'brl','Guia Valuation de Startups (material TFO), exemplo ilustrativo','2026-12-01','[A VALIDAR com fonte de mercado BR] — número do guia, em US$ convertido para R$ aprox.')
on conflict (grupo, estagio, chave) do nothing;

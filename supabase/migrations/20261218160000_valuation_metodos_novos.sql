-- Libera os métodos nacionais de estágio inicial/tração na tabela valuation_metodos:
-- Regra da Diluição, Mútuo Conversível e Múltiplos de Receita (ARR/MRR).
alter table valuation_metodos drop constraint if exists valuation_metodos_metodo_check;
alter table valuation_metodos add constraint valuation_metodos_metodo_check
  check (metodo = any (array[
    'berkus','scorecard','rfs','cost_duplicate','reputacao',
    'vcm','first_chicago','dcf','real_options','monte_carlo',
    'diluicao','mutuo_conversivel','multiplo_receita'
  ]));

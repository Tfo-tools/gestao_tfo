-- Corrige o vínculo atividade<->rúbrica do programa Centelha 3 (estava embaralhado:
-- a numeração "Atividade N" da seção 11 do projeto foi lida como "A-N") e adiciona a
-- evidência exigida por (atividade, rúbrica), ancorada no projeto + RFQ assinados.

alter table public.atividade_rubrica add column if not exists evidencia_exigida text;

-- Reconstrução do mapa correto (programa Fashion Mind / Centelha 3).
delete from public.atividade_rubrica
where atividade_id in (
  'c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','a5229a2f-7949-4e3f-9c94-4e9a46260522',
  '43474409-1d37-42bd-80fa-fb7bea098f79','20d4759a-24f6-464c-bc1f-8ed6f79b645d',
  '6cc44556-5841-4eef-9930-a7ac6fc18253','86f7fb58-ca0d-49c4-a1c2-2d502efa0ed6',
  '19cb61d9-4293-49ef-b228-6a08790cd20c','2d842148-a3c5-4192-87e3-7c1f34523d35',
  'ce19b260-56d4-4221-90fb-e216b7f23013','cff372ae-6349-43b6-b16e-068f98b68dbf'
);

insert into public.atividade_rubrica (atividade_id, rubrica_id) values
-- A-1: Data, QA, Juridica(contrap), Remanejado
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','fa821049-177b-4b88-bf61-3d7931c4b5c6'),
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','5531d539-50d5-4b4f-94a0-d74388232592'),
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','8fb3e415-c65e-4efc-8f5f-b0061edea211'),
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','6504c449-4b79-4311-8e11-5bfe0be67065'),
-- A-2: Cloud, Registro PI
('a5229a2f-7949-4e3f-9c94-4e9a46260522','46e54a22-1105-4f70-a349-74486e339434'),
('a5229a2f-7949-4e3f-9c94-4e9a46260522','03e765c6-207e-4252-989d-e61417e876ff'),
-- A-3: Data
('43474409-1d37-42bd-80fa-fb7bea098f79','fa821049-177b-4b88-bf61-3d7931c4b5c6'),
-- A-4: QA, Cloud, Juridica(contrap)
('20d4759a-24f6-464c-bc1f-8ed6f79b645d','5531d539-50d5-4b4f-94a0-d74388232592'),
('20d4759a-24f6-464c-bc1f-8ed6f79b645d','46e54a22-1105-4f70-a349-74486e339434'),
('20d4759a-24f6-464c-bc1f-8ed6f79b645d','8fb3e415-c65e-4efc-8f5f-b0061edea211'),
-- A-5: Data
('6cc44556-5841-4eef-9930-a7ac6fc18253','fa821049-177b-4b88-bf61-3d7931c4b5c6'),
-- A-6: Data, Motor
('86f7fb58-ca0d-49c4-a1c2-2d502efa0ed6','fa821049-177b-4b88-bf61-3d7931c4b5c6'),
('86f7fb58-ca0d-49c4-a1c2-2d502efa0ed6','088e89d9-11c3-410b-9d3e-982d2d9a2ecb'),
-- A-7: Motor, Assessoria Tecnica (subv), Assessoria Tecnica (contrap)
('19cb61d9-4293-49ef-b228-6a08790cd20c','088e89d9-11c3-410b-9d3e-982d2d9a2ecb'),
('19cb61d9-4293-49ef-b228-6a08790cd20c','d0746af7-7375-4369-877c-f12838f7f5cf'),
('19cb61d9-4293-49ef-b228-6a08790cd20c','21f96b12-f46f-46f0-81c5-1c69c964cfe5'),
-- A-8: Motor
('2d842148-a3c5-4192-87e3-7c1f34523d35','088e89d9-11c3-410b-9d3e-982d2d9a2ecb'),
-- A-9: Remanejado
('ce19b260-56d4-4221-90fb-e216b7f23013','6504c449-4b79-4311-8e11-5bfe0be67065'),
-- A-10: Data, Motor
('cff372ae-6349-43b6-b16e-068f98b68dbf','fa821049-177b-4b88-bf61-3d7931c4b5c6'),
('cff372ae-6349-43b6-b16e-068f98b68dbf','088e89d9-11c3-410b-9d3e-982d2d9a2ecb');

-- Evidência exigida por vínculo (14 com RFQ; A-4 sem vídeo, por não constar no projeto).
-- Os 6 de contrapartida/PI/remanejado ficam nulos até definição.
update public.atividade_rubrica ar set evidencia_exigida = v.txt
from (values
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','fa821049-177b-4b88-bf61-3d7931c4b5c6','Relatório de homologação e feedback assinado pelos clientes piloto; vídeo (screencast) das narrativas validadas.'),
('c417b24e-ccda-4faf-a2a4-7c2cd22be0fd','5531d539-50d5-4b4f-94a0-d74388232592','Relatório de homologação e feedback assinado pelos clientes piloto; vídeo (screencast) das narrativas validadas.'),
('a5229a2f-7949-4e3f-9c94-4e9a46260522','46e54a22-1105-4f70-a349-74486e339434','Relatório técnico de configuração dos módulos (infra cloud, segurança e módulos base); prints das interfaces operando em ambiente de desenvolvimento/homologação; comprovação da conformidade LGPD/Privacy by Design.'),
('43474409-1d37-42bd-80fa-fb7bea098f79','fa821049-177b-4b88-bf61-3d7931c4b5c6','Logs de processamento de carga de dados; prints das tabelas do banco de dados alimentadas com dados de teste.'),
('20d4759a-24f6-464c-bc1f-8ed6f79b645d','5531d539-50d5-4b4f-94a0-d74388232592','Relatório técnico de QA (testes integrados ponta a ponta, carga e concorrência); registros de comunicação ou protocolos de intenção com parceiros de ERP.'),
('20d4759a-24f6-464c-bc1f-8ed6f79b645d','46e54a22-1105-4f70-a349-74486e339434','Relatório de segurança/LGPD (criptografia e proteção de dados sensíveis).'),
('6cc44556-5841-4eef-9930-a7ac6fc18253','fa821049-177b-4b88-bf61-3d7931c4b5c6','Relatório de saneamento de dados; prints da interface de metas; logs técnicos da ingestão e do tratamento dos dados.'),
('86f7fb58-ca0d-49c4-a1c2-2d502efa0ed6','fa821049-177b-4b88-bf61-3d7931c4b5c6','Prints do banco de dados consolidado e da interface de rotulagem automática de SKUs.'),
('86f7fb58-ca0d-49c4-a1c2-2d502efa0ed6','088e89d9-11c3-410b-9d3e-982d2d9a2ecb','Prints do banco de dados consolidado e da interface de rotulagem automática de SKUs.'),
('19cb61d9-4293-49ef-b228-6a08790cd20c','088e89d9-11c3-410b-9d3e-982d2d9a2ecb','Vídeo (screencast) da versão estabilizada do motor, após os ajustes da homologação.'),
('19cb61d9-4293-49ef-b228-6a08790cd20c','d0746af7-7375-4369-877c-f12838f7f5cf','Relatório de recomendações de refino do produto (pós-homologação); relatório de GTM (estratégia de entrada no mercado e canais de aquisição); documento dos fluxos de Customer Success e onboarding, com métricas de retenção.'),
('2d842148-a3c5-4192-87e3-7c1f34523d35','088e89d9-11c3-410b-9d3e-982d2d9a2ecb','Relatório de inteligência e KPIs; prints das telas de performance e das narrativas geradas.'),
('cff372ae-6349-43b6-b16e-068f98b68dbf','fa821049-177b-4b88-bf61-3d7931c4b5c6','Relatório técnico de funcionalidades de decisão; vídeo (screencast) dos simuladores, alertas de ruptura e relatórios de divergência.'),
('cff372ae-6349-43b6-b16e-068f98b68dbf','088e89d9-11c3-410b-9d3e-982d2d9a2ecb','Relatório técnico de funcionalidades de decisão; vídeo (screencast) dos simuladores de markdown e de rentabilidade.')
) as v(aid, rid, txt)
where ar.atividade_id = v.aid::uuid and ar.rubrica_id = v.rid::uuid;

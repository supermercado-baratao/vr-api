-- Produtos fictícios para o desenvolvimento local (pnpm services:up)
INSERT INTO produto (id, descricaocompleta, descricaoreduzida, id_tipoembalagem) VALUES
  (38, 'CARNE BOVINA PATINHO KG', 'PATINHO KG', 4),
  (1001, 'ARROZ TIPO 1 5KG MARCA EXEMPLO', 'ARROZ T1 5KG EXEMPLO', 0),
  (1002, 'FEIJAO CARIOCA 1KG MARCA EXEMPLO', 'FEIJAO CARIOCA 1KG', 0),
  (1003, 'REFRIGERANTE COLA 2L MARCA EXEMPLO', 'REFRIG COLA 2L', 7),
  (1004, 'SABONETE 85G MARCA EXEMPLO ERVA DOCE', 'SABONETE 85G ERVA DOCE', 0),
  (1005, 'SABONETE 85G MARCA EXEMPLO LAVANDA', 'SABONETE 85G LAVANDA', 0),
  (1006, 'BISCOITO RECHEADO 140G DESCONTINUADO', 'BISC RECH 140G', 3);

INSERT INTO produtoautomacao (id_produto, codigobarras, qtdembalagem, id_tipoembalagem) VALUES
  (38, 38, 1, 4),
  (1001, 7890000000017, 1, 0),
  (1002, 7890000000024, 1, 0),
  (1003, 7890000000031, 1, 0),
  (1003, 17890000000038, 6, 5),
  (1004, 7890000000048, 1, 0),
  (1005, 7890000000055, 1, 0),
  (1006, 7890000000062, 1, 0);

INSERT INTO produtocomplemento
  (id_produto, id_loja, precovenda, precodiaseguinte, custocomimposto, id_situacaocadastro) VALUES
  (38, 1, 39.9000, 39.90, 0, 1),
  (1001, 1, 24.9000, 24.90, 18.3012, 1),
  (1002, 1, 7.9800, 6.98, 5.1000, 1),
  (1003, 1, 9.4900, 9.49, 6.7500, 1),
  (1004, 1, 2.4900, 2.49, 2.7000, 1),
  (1005, 1, 2.4900, 2.49, 1.6000, 1),
  (1006, 1, 5.9900, 5.99, 3.2000, 0);

-- Reajustes de hoje para a auditoria de preços (GET /price-audit), inspirados
-- num erro real: o café recebeu 0,03 no lugar de 8,98
INSERT INTO usuario (id, login, nome) VALUES (2, 'ANA', 'ANA SOUZA'), (3, 'CARLOS', 'CARLOS LIMA');

INSERT INTO produto (id, descricaocompleta, descricaoreduzida, id_tipoembalagem) VALUES
  (845, 'CAFE LOSANGO 250G ALMOFADA TORRADO MOIDO', 'CAFE LOSANGO 250G', 0);
INSERT INTO produtoautomacao (id_produto, codigobarras, qtdembalagem, id_tipoembalagem) VALUES
  (845, 7890000000079, 1, 0);
INSERT INTO produtocomplemento
  (id_produto, id_loja, precovenda, precodiaseguinte, custocomimposto, id_situacaocadastro) VALUES
  (845, 1, 8.9800, 8.98, 8.0000, 1);

INSERT INTO logpreco
  (id_loja, id_produto, id_usuario, datahora, datamovimento, precovendaanterior, precovenda, custocomimposto, imediato, observacao) VALUES
  (1, 845, 2, current_date + time '09:42:08', current_date, 9.75, 8.98, 8.0000, true, 'ADMINISTRACAO PRECO'),
  (1, 845, 3, current_date + time '10:38:05', current_date, 9.75, 0.03, 8.0000, true, 'ADMINISTRACAO PRECO'),
  (1, 845, 3, current_date + time '10:53:14', current_date, 8.98, 8.98, 8.0000, false, 'ADMINISTRACAO PRECO'),
  (1, 1002, 2, current_date + time '11:10:00', current_date, 7.98, 6.98, 5.1000, false, 'ADMINISTRACAO PRECO'),
  (1, 1004, 2, current_date + time '15:22:16', current_date, 2.29, 2.49, 2.7000, true, 'ADMINISTRACAO PRECO');

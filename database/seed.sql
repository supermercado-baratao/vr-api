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

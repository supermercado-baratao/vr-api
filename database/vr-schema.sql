-- Subconjunto do esquema do VR Software usado pela vr-api, só com as colunas
-- consultadas e os tipos do banco real (PostgreSQL 14). Serve ao banco local
-- de desenvolvimento e aos testes e2e: a API nunca roda testes contra o VR.
-- Ao consultar uma tabela ou coluna nova do VR, acrescente-a aqui.

CREATE TABLE loja (
  id integer PRIMARY KEY,
  descricao varchar(40) NOT NULL,
  id_situacaocadastro integer NOT NULL DEFAULT 1
);

CREATE TABLE tipoembalagem (
  id integer PRIMARY KEY,
  descricao char(2) NOT NULL,
  descricaocompleta varchar(30) NOT NULL
);

CREATE TABLE produto (
  id integer PRIMARY KEY,
  descricaocompleta varchar(60) NOT NULL,
  descricaoreduzida varchar(22),
  id_tipoembalagem integer REFERENCES tipoembalagem (id),
  qtdembalagem integer NOT NULL DEFAULT 1,
  pesavel boolean NOT NULL DEFAULT false,
  datacadastro timestamp NOT NULL DEFAULT now()
);

CREATE TABLE produtoautomacao (
  id serial PRIMARY KEY,
  id_produto integer NOT NULL REFERENCES produto (id),
  codigobarras numeric(14, 0) NOT NULL,
  qtdembalagem integer NOT NULL DEFAULT 1,
  id_tipoembalagem integer REFERENCES tipoembalagem (id)
);
CREATE UNIQUE INDEX un_produtoautomacao ON produtoautomacao (codigobarras);
CREATE INDEX idx_produtoautomacao ON produtoautomacao (id_produto, codigobarras);

CREATE TABLE produtocomplemento (
  id serial PRIMARY KEY,
  id_produto integer NOT NULL REFERENCES produto (id),
  id_loja integer NOT NULL REFERENCES loja (id),
  precovenda numeric(13, 4) NOT NULL DEFAULT 0,
  precodiaseguinte numeric(13, 4),
  custocomimposto numeric(13, 4) NOT NULL DEFAULT 0,
  id_situacaocadastro integer NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX un_produtocomplemento ON produtocomplemento (id_produto, id_loja);

CREATE TABLE usuario (
  id integer PRIMARY KEY,
  login varchar(12) NOT NULL,
  nome varchar(30) NOT NULL
);

-- Um registro por alteração do preço de venda. `imediato = false` é um preço
-- agendado para o dia seguinte; `observacao` diz a origem (ADMINISTRACAO PRECO,
-- CADASTRO PRODUTO, ...)
CREATE TABLE logpreco (
  id serial PRIMARY KEY,
  id_loja integer NOT NULL REFERENCES loja (id),
  id_produto integer NOT NULL REFERENCES produto (id),
  id_usuario integer NOT NULL REFERENCES usuario (id),
  datahora timestamp NOT NULL,
  precovenda numeric(11, 2) NOT NULL,
  precovendaanterior numeric(11, 2) NOT NULL,
  custocomimposto numeric(13, 4) NOT NULL,
  imediato boolean NOT NULL,
  datamovimento date NOT NULL,
  observacao varchar(200) DEFAULT ''
);
CREATE INDEX idx1_logpreco ON logpreco (datamovimento, id_loja, id_produto);

-- Tabelas de domínio com os valores do VR
INSERT INTO loja (id, descricao) VALUES (1, 'LOJA 1'), (2, 'LOJA 2');

INSERT INTO tipoembalagem (id, descricao, descricaocompleta) VALUES
  (0, 'UN', 'UNIDADE'), (1, 'CX', 'CAIXA'), (2, 'LA', 'LATA'),
  (3, 'PT', 'PACOTE'), (4, 'KG', 'QUILO'), (5, 'FD', 'FARDO'),
  (6, 'MT', 'METRO'), (7, 'GF', 'GARRAFA'), (8, 'PC', 'PECA'),
  (9, 'LT', 'LITRO'), (14, 'BD', 'BANDEJA');

-- Mesmo role do VR real: somente leitura
GRANT SELECT ON ALL TABLES IN SCHEMA public TO relatorios;

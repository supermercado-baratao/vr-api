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

CREATE TABLE fornecedor (
  id integer PRIMARY KEY,
  razaosocial varchar(40) NOT NULL,
  nomefantasia varchar(60) NOT NULL,
  cnpj numeric(14, 0) NOT NULL
);

CREATE TABLE situacaomanifestacaonfe (
  id integer PRIMARY KEY,
  descricao varchar(50) NOT NULL
);

-- Notas baixadas da SEFAZ pelo VR Gerenciador XML, com o XML completo
-- (`nfeProc`). `id_situacaomanifestacaonfe` é a manifestação do destinatário
CREATE TABLE notaentradanfe (
  id serial PRIMARY KEY,
  id_loja integer NOT NULL REFERENCES loja (id),
  id_fornecedor integer NOT NULL REFERENCES fornecedor (id),
  numeronota integer NOT NULL,
  dataentrada timestamp NOT NULL,
  xml text NOT NULL,
  importado boolean NOT NULL,
  chavenfe varchar(44) NOT NULL,
  datahorarecebimento timestamp NOT NULL DEFAULT '1900-01-01 00:00:00',
  id_situacaonfe integer NOT NULL DEFAULT 1,
  id_situacaomanifestacaonfe integer REFERENCES situacaomanifestacaonfe (id),
  serie varchar(4),
  valortotal numeric(11, 2)
);
CREATE INDEX idx1_notaentradanfe ON notaentradanfe (id_loja, id_fornecedor, dataentrada);
CREATE INDEX idx3_notaentradanfe ON notaentradanfe (chavenfe);

CREATE TABLE notaentradanfetipoevento (
  id integer PRIMARY KEY,
  descricao varchar(30)
);

CREATE TABLE notaentradanfeevento (
  id serial PRIMARY KEY,
  id_notaentradanfe integer NOT NULL REFERENCES notaentradanfe (id),
  id_tipoevento integer NOT NULL REFERENCES notaentradanfetipoevento (id),
  numeroprotocolo varchar(15),
  datahoraevento timestamp
);

-- Notas lançadas no VR. `id_situacaonotaentrada`: 0 não finalizada, 1 finalizada
CREATE TABLE notaentrada (
  id serial PRIMARY KEY,
  id_loja integer NOT NULL REFERENCES loja (id),
  numeronota integer NOT NULL,
  id_fornecedor integer NOT NULL REFERENCES fornecedor (id),
  dataentrada date NOT NULL,
  id_situacaonotaentrada integer NOT NULL,
  chavenfe varchar(44) NOT NULL DEFAULT '',
  valortotal numeric(11, 2) NOT NULL DEFAULT 0
);

-- Código do produto em cada fornecedor (`codigoexterno`, o `cProd` da nota) e
-- quantas unidades do VR vêm em cada unidade dele: é assim que o VR importa o XML
CREATE TABLE produtofornecedor (
  id serial PRIMARY KEY,
  id_produto integer NOT NULL REFERENCES produto (id),
  id_fornecedor integer NOT NULL REFERENCES fornecedor (id),
  codigoexterno varchar(40),
  qtdembalagem integer
);

-- Outros códigos do mesmo produto no fornecedor
CREATE TABLE produtofornecedorcodigoexterno (
  id serial PRIMARY KEY,
  id_produtofornecedor bigint NOT NULL REFERENCES produtofornecedor (id),
  codigoexterno varchar(40),
  qtdembalagem integer
);

-- Tabelas de domínio com os valores do VR
INSERT INTO loja (id, descricao) VALUES (1, 'LOJA 1'), (2, 'LOJA 2');

INSERT INTO tipoembalagem (id, descricao, descricaocompleta) VALUES
  (0, 'UN', 'UNIDADE'), (1, 'CX', 'CAIXA'), (2, 'LA', 'LATA'),
  (3, 'PT', 'PACOTE'), (4, 'KG', 'QUILO'), (5, 'FD', 'FARDO'),
  (6, 'MT', 'METRO'), (7, 'GF', 'GARRAFA'), (8, 'PC', 'PECA'),
  (9, 'LT', 'LITRO'), (14, 'BD', 'BANDEJA');

INSERT INTO situacaomanifestacaonfe (id, descricao) VALUES
  (0, 'NENHUM'), (1, 'CONFIRMACAO DA OPERACAO'), (2, 'CIENCIA DA OPERACAO'),
  (3, 'DESCONHECIMENTO DA OPERACAO'), (4, 'OPERACAO NAO REALIZADA'),
  (5, 'INSUCESSO NA ENTREGA DA NF-e'), (6, 'CANCELAMENTO DO INSUCESSO NA ENTREGA DA NF-e');

INSERT INTO notaentradanfetipoevento (id, descricao) VALUES
  (100, 'AUTORIZADO O USO DA NFE'), (101, 'CANCELAMENTO DE NFE'), (110, 'USO DENEGADO'),
  (210210, 'CIÊNCIA DA EMISSÃO'), (210200, 'CONFIRMAÇÃO DA OPERAÇÃO'),
  (210220, 'DESCONHECIMENTO DA OPERAÇÃO'), (210240, 'OPERAÇÃO NÃO REALIZADA');

-- Mesmo role do VR real: somente leitura
GRANT SELECT ON ALL TABLES IN SCHEMA public TO relatorios;

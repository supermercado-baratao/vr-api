# vr-api

API REST **somente leitura** sobre o banco do ERP **VR Software** (PostgreSQL), para os apps da loja consultarem produtos, preços e conferirem ofertas sem exportar planilhas. Construída com **NestJS 12** e **Fastify**, na mesma estrutura do `nest-api-petrus-dev`.

A API nunca escreve no VR: o banco é o mesmo dos PDVs da loja.

## Stack

- NestJS 12 + Fastify
- PostgreSQL via `pg` (node-postgres), com SQL parametrizado nos repositories
- Autenticação dos apps clientes por API key
- `class-validator` / `class-transformer`
- Swagger (`@nestjs/swagger`)
- Rate limit (`@nestjs/throttler`) e security headers nativos do NestJS
- Logs estruturados com `nestjs-pino` e health check com `@nestjs/terminus`
- Jest + testes e2e com `app.inject` contra um Postgres local com o esquema do VR
- ESLint, Prettier, Husky, lint-staged e commitlint (emoji convention)

## Pré-requisitos

- Node.js 24 (`nvm use`, ver `.nvmrc`)
- pnpm 11
- Docker (para o Postgres local)

## Como rodar

```bash
pnpm install
pnpm services:up   # sobe o Postgres local (porta 5434) e espera ficar healthy
pnpm start:dev     # http://localhost:3000
```

O Postgres local **não é o VR**: ele tem só as tabelas e colunas que a API consulta (`database/vr-schema.sql`), com produtos fictícios no banco `vr` (`database/seed.sql`) e o banco vazio `vr_test` para os testes. O role `relatorios` local é somente leitura, como no VR real.

Para apontar o desenvolvimento para o VR de verdade, crie um `.env.development.local` (fora do git, tem precedência sobre o `.env.development`):

```bash
VR_DATABASE_URL=postgres://relatorios:<senha>@<host do VR>:<porta>/vr
```

Use sempre o role somente leitura `relatorios`, nunca o `postgres`.

A documentação Swagger fica em `http://localhost:3000/` (desabilitada quando `NODE_ENV=production`). Para testar pelo Swagger, clique em **Authorize** e informe a chave do `.env.development`.

## Variáveis de ambiente

O arquivo carregado é `.env.<NODE_ENV>.local` e depois `.env.<NODE_ENV>` (padrão `development`); variáveis do ambiente têm precedência sobre os dois. Elas são validadas na inicialização (`src/config/env.validation.ts`) e a aplicação não sobe se alguma for inválida.

| Variável               | Obrigatória | Padrão        | Descrição                                                                                      |
| ---------------------- | ----------- | ------------- | ---------------------------------------------------------------------------------------------- |
| `NODE_ENV`             | não         | `development` | `development`, `production` ou `test`                                                          |
| `PORT`                 | não         | `3000`        | Porta HTTP                                                                                     |
| `VR_DATABASE_URL`      | sim         | —             | Connection string do banco do VR (role somente leitura)                                        |
| `VR_DATABASE_POOL_MAX` | não         | `2`           | Conexões simultâneas com o VR (1 a 10); o role `relatorios` do VR aceita no máximo 3           |
| `VR_STATEMENT_TIMEOUT` | não         | `15000`       | Tempo máximo de cada query, em milissegundos                                                   |
| `VR_STORE_ID`          | não         | `1`           | Loja (`loja.id`) cujos preços, custos e situação são consultados                               |
| `API_KEYS`             | sim         | —             | Chaves dos apps, `nome:chave` separados por vírgula; chaves com 32+ caracteres `[A-Za-z0-9_-]` |
| `CORS_ORIGIN`          | não         | —             | Origens permitidas, separadas por vírgula (vazio = off)                                        |
| `LOG_LEVEL`            | não         | `info`        | `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent` (`.env.test` usa `silent`)      |
| `THROTTLE_TTL`         | não         | `60000`       | Janela do rate limit global (ms)                                                               |
| `THROTTLE_LIMIT`       | não         | `100`         | Requisições permitidas por janela                                                              |

Para gerar uma chave: `openssl rand -base64 48 | tr '+/' '-_' | tr -d '='`.

> ⚠️ `.env.development` e `.env.test` são versionados só para o ambiente local e apontam para o Postgres do Docker. **Nada da rede da loja vai para o git**: o endereço e a senha do VR e as chaves de produção ficam no ambiente do servidor (ou em `.env*.local`/`.env.production`, ignorados pelo git).

## Endpoints

| Método | Rota                                | Autenticação | Descrição                                                       |
| ------ | ----------------------------------- | ------------ | --------------------------------------------------------------- |
| `GET`  | `/health`                           | —            | Health check (`SELECT 1` no VR)                                 |
| `GET`  | `/products`                         | API key      | Busca produtos pela descrição (paginado)                        |
| `GET`  | `/products/codes/:code`             | API key      | Produto por código de barras ou código interno                  |
| `POST` | `/offers/validate`                  | API key      | Confere os preços de uma oferta contra o VR (não grava nada)    |
| `GET`  | `/price-audit`                      | API key      | Aponta reajustes de preço suspeitos do dia                      |
| `GET`  | `/price-audit/new-products`         | API key      | Produtos cadastrados no dia, com os preços suspeitos            |
| `GET`  | `/incoming-invoices/pending`        | API key      | Notas de compra sem lançamento nem manifesto conclusivo         |
| `GET`  | `/incoming-invoices/unconfirmed`    | API key      | Notas lançadas que ainda esperam a confirmação, dentro do prazo |
| `GET`  | `/incoming-invoices/entry-issues`   | API key      | Notas com lançamento não finalizado ou de outro valor           |
| `GET`  | `/incoming-invoices/:accessKey`     | API key      | Uma nota recebida, com o XML lido                               |
| `GET`  | `/incoming-invoices/:accessKey/xml` | API key      | O XML da nota, como o VR guardou                                |

### Autenticação

Cada app cliente tem a sua chave em `API_KEYS` e a envia em `Authorization: Bearer <chave>`. Sem chave, ou com uma chave desconhecida, a resposta é `401`. O nome do app (`sb-instagram`, `cotacoes`, ...) aparece como `client` nos logs de cada requisição, e uma chave pode ser trocada ou revogada sem afetar os outros apps.

### Produtos

O produto traz os dados do cadastro, os códigos de barras e, em `store`, os dados da loja de `VR_STORE_ID`:

```json
{
  "id": 233,
  "description": "REFRIG COLA 1,5LT PET",
  "shortDescription": "REFRIG COLA 1,5LT",
  "unit": "UN",
  "codes": [
    { "code": "7890000000031", "unit": "UN", "quantity": 1 },
    { "code": "17890000000038", "unit": "PC", "quantity": 6 }
  ],
  "store": {
    "active": true,
    "priceInCents": 998,
    "nextDayPriceInCents": 998,
    "costInCents": 697
  }
}
```

- **Valores em centavos** (inteiros): o VR guarda 4 casas decimais, arredondadas para centavos. Os valores do banco **não** são escalados; o `/10000` do app de cotações vem da exportação em xlsx.
- `codes` vem da menor para a maior embalagem. `quantity` é quantas unidades cada leitura do código vende: o EAN de um fardo com 6 tem `quantity: 6`, e o preço continua sendo o da unidade.
- `store` é `null` quando o produto não tem cadastro na loja. `nextDayPriceInCents` é igual ao preço atual quando não há preço agendado. `costInCents: 0` costuma ser produto sem custo cadastrado (comum em cortes de açougue).

**`GET /products/codes/:code`** procura o código (1 a 14 dígitos) primeiro como código de barras (`produtoautomacao`, que também guarda os códigos de balança) e, se nenhum casar, como `produto.id`. A resposta diz como casou: `{ matchedBy: "barcode" | "id", matchedCode, product }`, e `matchedCode` traz a embalagem do código lido. Zeros à esquerda são ignorados, como no VR.

**`GET /products`** busca pela descrição completa: cada palavra de `search` precisa aparecer, em qualquer ordem e sem diferenciar maiúsculas. A paginação é por cursor (keyset) em `produto.id`:

| Query    | Padrão | Descrição                                          |
| -------- | ------ | -------------------------------------------------- |
| `search` | —      | Palavras da descrição (até 100 caracteres)         |
| `limit`  | `20`   | Itens por página (1 a 100)                         |
| `cursor` | —      | `nextCursor` da página anterior; omita na primeira |

### Conferência de ofertas

`POST /offers/validate` é a regra da skill `validar-oferta` como endpoint. O corpo é neutro, sem depender do formato de nenhum app:

```json
{
  "items": [
    {
      "description": "Sabonete 85g",
      "codes": ["7890000000048", "7890000000055"],
      "priceInCents": 249
    }
  ]
}
```

Cada código recebe um status, do mais grave ao menos grave:

| Status                   | Quando                                                               |
| ------------------------ | -------------------------------------------------------------------- |
| `not_found`              | Nenhum produto com o código (nem como código de barras, nem como id) |
| `not_in_store`           | O produto não tem cadastro na loja                                   |
| `inactive`               | O produto está inativo na loja                                       |
| `price_mismatch`         | O preço de venda atual é diferente do preço da oferta                |
| `next_day_price_differs` | Preço certo hoje, mas o preço agendado para amanhã é outro           |
| `below_cost`             | Preço certo, mas abaixo do custo com imposto                         |
| `ok`                     | Tudo certo                                                           |

O item fica com o pior status entre os seus códigos, e `summary` conta os itens por status. Para um código não encontrado com dígito verificador de GTIN inválido, `suggestions` lista os códigos de barras cadastrados a um dígito de distância (provável erro de digitação). A loja não usa a tabela `oferta` do VR: o preço de oferta é lançado direto no preço de venda, e por isso a conferência é contra `produtocomplemento.precovenda`.

A conferência não compara descrições: o cliente recebe a descrição do VR em `match.product.description` para mostrar ao lado da sua.

### Auditoria de reajustes

`GET /price-audit?date=AAAA-MM-DD` lista as alterações de preço do dia, registradas pelo VR em `logpreco`, e aponta as que parecem erro de digitação, como 0,03 no lugar de 8,98. Sem `date`, audita o dia de hoje no relógio do VR. O dia é a data de movimento (`datamovimento`) do VR. Cada alteração traz:

- o usuário, a hora, a origem (`ADMINISTRACAO PRECO`, `CADASTRO PRODUTO`, ...) e se vale na hora (`immediate: true`) ou é o preço do dia seguinte;
- o preço anterior e o novo, a variação e a margem sobre o custo;
- `current`, com os preços de agora: quando ele difere do preço registrado, o reajuste já foi corrigido.

Em `scheduled` vêm os produtos ativos cujo preço agendado para o dia seguinte (`precodiaseguinte`) difere do atual, conferidos com as mesmas regras. Essa lista não depende de `date`.

| Status     | Motivos (`reasons`)                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `critical` | `near_zero_price` (abaixo de R$ 0,10), `sharp_drop` (−70% ou mais), `sharp_raise` (+200% ou mais) |
| `warning`  | `drop` (−30% ou mais), `raise` (+100% ou mais), `below_cost` (abaixo do custo com imposto)        |
| `ok`       | —                                                                                                 |

#### Produtos cadastrados

`GET /price-audit/new-products?date=AAAA-MM-DD` lista os produtos cadastrados no dia (`produto.datacadastro`) que têm cadastro na loja de `VR_STORE_ID`, inclusive os inativos (`active`), com o preço e o custo de agora. Sem `date`, vale o dia de hoje no relógio do VR. O preço de agora é conferido com as mesmas regras, como um preço sem preço anterior: um produto cadastrado sem preço (`priceInCents: 0`) é `near_zero_price`, e um abaixo do custo é `below_cost`. `registeredBy` é quem deu o primeiro preço ao produto no dia do cadastro (o `logpreco` sem preço anterior), ou `null` quando o VR não registrou esse preço. A lista vem do mais grave ao menos grave e, em cada status, do cadastro mais recente, com `summary` contando os produtos por status.

O custo nunca deixa um reajuste crítico. No VR ele muitas vezes está errado, como o custo da caixa num produto vendido por unidade. Os limites, em `PRICE_AUDIT_THRESHOLDS`, foram calibrados com 180 dias de reajustes da loja: ±30% marcaria cerca de 5 reajustes por dia, a maioria legítimos, como fim de oferta, enquanto os erros reais passaram de −70%. Produtos recém-cadastrados, sem preço anterior, são conferidos só pelo preço novo e pelo custo.

### Notas de compra recebidas

O VR Gerenciador XML consulta a SEFAZ a cada hora (distribuição de DF-e por NSU) e guarda cada nota destinada à loja em `notaentradanfe`, **com o XML completo no banco**: não há pasta de XMLs no compartilhamento do VR. Para baixar o XML ele envia sozinho a **ciência da operação**, que não é um manifesto conclusivo, e por isso quase todas as notas ficam com `id_situacaomanifestacaonfe = 2`. O lançamento da nota no VR fica em `notaentrada`, ligado pela chave de acesso.

`GET /incoming-invoices/pending?since=AAAA-MM-DD` lista as notas **pendentes**: sem lançamento em `notaentrada` e com manifestação `none` ou `acknowledged` (só ciência). Confirmação, desconhecimento e operação não realizada já são manifestos e saem da lista. Sem `since`, vale `2026-01-01`: as notas anteriores à migração do Sambanet para o VR foram lançadas no sistema antigo. A data é a de emissão do XML (`dhEmi`), não o `dataentrada` do VR, que fica de 3 dias antes até 3 meses depois dela.

A lista vem da emissão mais antiga para a mais recente. Cada nota traz `ageInDays`, os dias desde a emissão no relógio do VR, e `urgent: true` acima de `URGENT_AFTER_DAYS` (30) dias. Os campos da lista são lidos do XML pelo próprio banco, sem trafegar o XML inteiro, e o fornecedor vem do cadastro `fornecedor` do VR, cujo CNPJ é sempre o do emitente.

`GET /incoming-invoices/:accessKey` devolve qualquer nota recebida, pendente ou não, com `entry` (o lançamento no VR, ou `null`), `pending`, os eventos registrados em `notaentradanfeevento` e `document`, a NF-e lida do XML: emitente, destinatário, itens com impostos, totais, transporte, duplicatas, pagamentos, protocolo de autorização, notas referenciadas e informações adicionais. Valores em centavos; quantidade e preço unitário com as casas do XML. O leitor (`nfe-parser.ts`) foi conferido com as 5.460 notas de 2026 do VR: todas leram, com o total igual ao `valortotal` do VR e a soma dos itens igual ao `vProd`.

`GET /incoming-invoices/:accessKey/xml` devolve o XML como o VR guardou (`application/xml`).

Toda nota da lista traz também:

- `manifestationDeadline` e `daysToDeadline`: o prazo do manifesto conclusivo, **90 dias da autorização** (`dhRecbto`) desde 01/06/2026, pelo Ajuste SINIEF 14/2026 e a NT 2020.001 v1.60 (antes eram 180). Vencido o prazo, a operação pode ser presumida confirmada. O valor fica em `MANIFESTATION_DEADLINE_DAYS`.
- `firstDueDate` e `overdue`: o vencimento mais próximo das duplicatas e se ele já passou. Numa nota sem lançamento, é boleto que pode ser cobrado sem a mercadoria ter entrado.
- `entry`: o lançamento no VR (com o valor lançado), ou `null`.

`GET /incoming-invoices/unconfirmed` lista as notas **lançadas** que ainda estão só com ciência (ou sem manifestação) e cujo prazo não venceu, do prazo mais próximo para o mais distante: são as que ainda pedem a confirmação da operação. Em 2026, 5.214 das 5.216 notas lançadas estavam assim.

`GET /incoming-invoices/entry-issues?since=` lista as notas com lançamento **não finalizado** (`not_finalized`) ou com valor lançado diferente do XML (`total_mismatch`). Como o VR importa o valor do XML, a segunda nunca apareceu em 2026; ela fica como proteção.

No detalhe, `itemChecks` confere cada item com o cadastro do VR, na ordem de `document.items`. O produto é achado como o próprio VR importa a nota: pelo código do produto no fornecedor (`produtofornecedor.codigoexterno` e `produtofornecedorcodigoexterno`), com a embalagem cadastrada ali (`qtdembalagem`), e, sem ele, pelo `cEAN` e depois pelo `cEANTrib` em `produtoautomacao`. O custo da nota por unidade do VR (valor do item menos desconto, mais frete, seguro, outras despesas, ICMS ST e IPI, dividido pela quantidade vezes a embalagem) é comparado com o `custocomimposto` da loja:

| Status           | Quando                                                                     |
| ---------------- | -------------------------------------------------------------------------- |
| `not_registered` | Nenhum produto com o código do fornecedor nem com o GTIN                   |
| `cost_diverges`  | Custo da nota a 25% ou mais do custo do VR (`ITEM_COST_TOLERANCE_PERCENT`) |
| `no_cost`        | Produto sem custo na loja                                                  |
| `ok`             | —                                                                          |

Em 150 notas lançadas (1.330 itens), todos os itens acharam o produto e 3,5% divergiram 25% ou mais. Boa parte das divergências é embalagem errada no cadastro do fornecedor (refrigerante com `x6` vendido por unidade), o que também vale corrigir.

### Observabilidade

- **Logs estruturados**: JSON via `nestjs-pino` (em development, pelo `pino-pretty`). O nível vem de `LOG_LEVEL`.
- **Correlation id**: cada requisição recebe um `requestId`, que reaproveita o header `X-Request-Id` de quem chamou quando é válido (até 128 caracteres de `[A-Za-z0-9_.-]`) e volta no header `X-Request-Id` da resposta.
- **Redact**: `authorization`, `cookie` e `set-cookie` aparecem como `[Redacted]`, então a chave do app nunca vai para os logs.
- **Erros inesperados**: o `AllExceptionsFilter` loga o erro com stack e `requestId`, e o cliente recebe `500` sem detalhes internos.
- **Health check**: `GET /health` faz `SELECT 1` no VR e responde `503` quando ele está fora do ar. A rota é pública, fica fora do rate limit e não gera log de requisição.

### Proteções do banco do VR

- Pool pequeno (`VR_DATABASE_POOL_MAX`, padrão 2), porque o banco é o mesmo dos PDVs.
- Cada sessão abre com `default_transaction_read_only=on`: mesmo com um role que pudesse escrever, a API não consegue alterar o VR.
- `search_path=public`: o banco do VR tem outros schemas com tabelas de mesmo nome (`atacarejo`, `van`).
- `statement_timeout` por query (`VR_STATEMENT_TIMEOUT`), além do limite do próprio role.
- Todo valor vindo do cliente vai como parâmetro (`$1`, `$2`, ...), nunca concatenado no SQL.

## Scripts

| Script                       | Descrição                                    |
| ---------------------------- | -------------------------------------------- |
| `pnpm start:dev`             | Modo desenvolvimento com watch               |
| `pnpm build`                 | Compila para `dist/`                         |
| `pnpm start:prod`            | Executa a versão compilada                   |
| `pnpm test:e2e`              | Testes e2e (usa o banco `vr_test` do Docker) |
| `pnpm test`                  | Testes unitários                             |
| `pnpm typecheck`             | Checagem de tipos                            |
| `pnpm eslint:check` / `:fix` | Lint                                         |
| `pnpm prettier:check`/`:fix` | Formatação                                   |
| `pnpm services:up` / `:down` | Sobe/derruba o Postgres local                |

## Testes

Os testes e2e sobem a aplicação completa com `setupApp` (mesma configuração do `main.ts`) contra o banco `vr_test` do Postgres local (`pnpm services:up`). A API se conecta como `relatorios`, somente leitura, como em produção; o orchestrator monta cada cenário por uma conexão de escrita própria (`TEST_FIXTURES_DATABASE_URL`) e limpa as tabelas entre os testes. **Os testes nunca rodam contra o VR.**

Ao consultar uma tabela ou coluna nova do VR, acrescente-a em `database/vr-schema.sql` com o tipo do banco real e recrie os bancos com `pnpm services:down && pnpm services:up` (o `services:down` apaga os dados locais, que são só fictícios).

O Jest roda com `--experimental-vm-modules` porque o NestJS 12 é distribuído como ESM.

## Deploy

A imagem é publicada no GitHub Container Registry, para `linux/amd64` e `linux/arm64`:

```bash
docker pull ghcr.io/supermercado-baratao/vr-api:latest
```

Ela roda com `NODE_ENV=production` (Swagger desligado) e escuta na porta `3000`. A configuração vem só de variáveis de ambiente: no mínimo `VR_DATABASE_URL` e `API_KEYS` (veja [Variáveis de ambiente](#variáveis-de-ambiente)). O container tem um `HEALTHCHECK` que consulta o `/health`, então o `docker ps` mostra `unhealthy` quando o VR não responde.

```bash
docker run -d --name vr-api -p 3000:3000 --env-file vr-api.env ghcr.io/supermercado-baratao/vr-api:latest
```

O servidor precisa alcançar o Postgres do VR, e o `pg_hba.conf` do VR precisa aceitar o role `relatorios` vindo do IP do servidor. Gere uma chave por app, com pelo menos 32 caracteres:

```bash
openssl rand -base64 48 | tr '+/' '-_' | tr -d '='
```

### Nova versão

1. Atualize o `version` do `package.json` (por exemplo `0.2.0`) num PR e faça o merge.
2. Crie e envie a tag com o mesmo número:

   ```bash
   git tag v0.2.0
   git push origin v0.2.0
   ```

O workflow `release.yml` confere se a tag bate com o `package.json`, constrói a imagem nas duas arquiteturas, sobe com o Postgres local e testa o `/health` e uma busca de produto, publica as tags `0.2.0` e `0.2` no GHCR e cria a release no GitHub. Nos PRs que mexem no `Dockerfile`, ele só constrói e testa, sem publicar. O `ci.yml` roda commitlint, tipos, lint, prettier, testes unitários, build e e2e em todo PR.

## Estrutura

```
.github/workflows/     # ci.yml (PRs) e release.yml (imagem no GHCR por tag)
database/              # esquema mínimo do VR, seed e init do Postgres local
src/
├── common/
│   ├── database/      # Database (pool pg somente leitura) e helpers de SQL
│   ├── decorators/    # @Public, decorators de documentação
│   ├── dto/           # DTOs compartilhados (erro, paginação)
│   ├── filters/       # AllExceptionsFilter (global)
│   ├── logging/       # configuração do pino e correlation id (X-Request-Id)
│   ├── pagination/    # cursor opaco (encode/decode) e tipos de página
│   ├── transforms/    # transformações do class-transformer (trim)
│   ├── types/
│   └── validators/    # validações compartilhadas (@IsProductCode)
├── config/            # validação das variáveis de ambiente e leitura de API_KEYS
├── modules/
│   ├── auth/          # ApiKeyGuard (global)
│   ├── health/        # GET /health (terminus)
│   ├── incoming-invoice/ # notas de compra recebidas da SEFAZ
│   ├── offer/         # conferência de ofertas
│   ├── price-audit/   # auditoria de reajustes
│   └── product/       # consultas de produtos
├── tests/             # orchestrator e testes e2e
├── app.module.ts      # importa os módulos e registra pipe e guards globais
├── app.setup.ts       # configuração compartilhada entre main.ts e testes
└── main.ts
```

Cada módulo segue o mesmo formato (exemplo de `product`):

```
modules/product/
├── dto/                  # contrato HTTP (validação + Swagger), exportado pelo index.ts
├── product.controller.ts
├── product.exception.ts  # exceções de domínio (estendem as exceções HTTP do Nest)
├── product.mapper.ts     # linha do SQL -> tipo de domínio
├── product.module.ts
├── product.repository.ts # SQL do VR (somente leitura)
├── product.service.ts    # regras e API pública do módulo
└── product.types.ts      # tipos de domínio (Product, ProductMatch, ...)
```

Regras puras, sem banco, ficam em arquivos próprios com testes unitários ao lado (ex.: `offer/offer-validation.ts` e `offer-validation.spec.ts`).

## Convenções

- **Nomes de tipos**: sem notação húngara (`Product`, não `TProduct`/`IProduct`), imposto pela regra `@typescript-eslint/naming-convention`.
- **Sufixos**: `*Dto` para DTOs e `*Exception` para exceções de domínio, em arquivos `*.exception.ts`.
- **A classe é o contrato**: controllers, services e repositories não têm interface separada, e a semântica de cada método fica no JSDoc da classe.
- **`find*` x `get*`**: os repositories usam `find*` e retornam `null`, ou listas e mapas possivelmente vazios; os services usam `get*`, que lança exceção de domínio (ex.: `ProductNotFoundException`).
- **SQL**: só nos repositories, sempre parametrizado, com as colunas do VR renomeadas para `snake_case` em inglês no `SELECT` e convertidas pelo mapper. Nomes de tabelas e colunas do VR ficam só no SQL.
- **API em inglês, documentação em português**: rotas, campos e mensagens de erro em inglês; README e comentários em português.
- **Lint estrito**: `no-explicit-any`, `no-floating-promises` e `no-unsafe-*` estão ativas.

### Fronteiras entre módulos

A API pública de um módulo é o seu **service**. Os repositories são privados: os módulos exportam só o service (`exports: [ProductService]`), e quem precisa dos dados de outro módulo passa por ele.

| Módulo        | Importa         | Usa                                                     |
| ------------- | --------------- | ------------------------------------------------------- |
| `OfferModule` | `ProductModule` | `ProductService.findManyByCodes` e `ProductResponseDto` |

As fronteiras são impostas pelo `eslint-plugin-boundaries` (`boundaries/dependencies`):

- dentro do próprio módulo, qualquer import é permitido;
- de outro módulo, só `*.module.ts`, `*.service.ts`, `*.types.ts`, `*.events.ts` e o `dto/index.ts` (para compor contratos HTTP, como a conferência que devolve o `ProductResponseDto`);
- `common` e `config` não importam de `modules`;
- os testes e2e e os arquivos da raiz (`main.ts`, `app.*`) compõem a aplicação e ficam livres.

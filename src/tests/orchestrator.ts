import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test, TestingModule } from '@nestjs/testing'
import { Pool } from 'pg'

import { AppModule } from '@/app.module'
import { createFastifyAdapter, setupApp } from '@/app.setup'
import {
  buildNfeXml,
  type NfeXmlFixture
} from '@/modules/incoming-invoice/nfe-xml.fixture'

/** Produto a criar no banco de testes; `store: null` cria sem cadastro na loja */
export type ProductFixture = {
  id: number
  description?: string
  shortDescription?: string | null
  /** `produto.datacadastro`, `YYYY-MM-DD HH:mm:ss`; padrão: agora */
  registeredAt?: string
  /** `tipoembalagem.id` (0 = UN, 4 = KG, 5 = FD, ...) */
  packagingTypeId?: number
  codes?: { code: string; quantity?: number; packagingTypeId?: number }[]
  store?: {
    storeId?: number
    price: string
    nextDayPrice?: string | null
    cost?: string
    active?: boolean
  } | null
}

/** Alteração de preço registrada pelo VR (`logpreco`); valores com 2 casas */
export type PriceLogFixture = {
  productId: number
  userId?: number
  storeId?: number
  /** `YYYY-MM-DD HH:mm:ss`, no horário da loja */
  changedAt: string
  /** Padrão: a data de `changedAt` */
  movementDate?: string
  previousPrice: string
  price: string
  cost?: string
  immediate?: boolean
  origin?: string
}

/** Nota baixada pelo VR Gerenciador XML (`notaentradanfe`) */
export type IncomingInvoiceFixture = NfeXmlFixture & {
  accessKey: string
  storeId?: number
  /** `situacaomanifestacaonfe.id`: padrão 2, ciência (o que o VR faz sozinho) */
  manifestationId?: number | null
  /** Padrão: o dia de `issuedAt` */
  entryDate?: string
  receivedAt?: string
  /** Cria o fornecedor do emitente se ainda não existir */
  supplierId?: number
}

/** Chaves do `.env.test` */
export const API_KEYS = {
  sbInstagram: 'test-key-sb-instagram-0123456789abcdef',
  cotacoes: 'test-key-cotacoes-0123456789abcdefgh'
}

let moduleFixture: TestingModule | null = null
let fixtures: Pool | null = null

const initializeApp = async () => {
  // Impede que os testes escrevam num banco que não seja o de testes (.env.test)
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('E2E tests must run with NODE_ENV=test')
  }

  moduleFixture = await Test.createTestingModule({
    imports: [AppModule]
  }).compile()

  const app = moduleFixture.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(),
    { bufferLogs: true }
  )
  setupApp(app)
  await app.init()
  await app.getHttpAdapter().getInstance().ready()

  // A API só lê; os cenários são montados por uma conexão de escrita própria,
  // criada depois do ConfigModule carregar o `.env.test`
  const connectionString = process.env.TEST_FIXTURES_DATABASE_URL
  if (!connectionString?.endsWith('/vr_test')) {
    throw new Error('TEST_FIXTURES_DATABASE_URL must point to vr_test')
  }
  fixtures = new Pool({ connectionString, max: 1 })

  return app
}

const closeApp = async (app: NestFastifyApplication | null) => {
  await app?.close()
  await fixtures?.end()
  fixtures = null
}

const clearDatabase = async () => {
  await fixtures!.query(
    `TRUNCATE logpreco, usuario, produtocomplemento, produtoautomacao, produto,
       notaentradanfeevento, notaentradanfe, notaentrada, produtofornecedorcodigoexterno,
       produtofornecedor, fornecedor RESTART IDENTITY`
  )
}

const createUser = async (id: number, login: string, name: string) => {
  await fixtures!.query(
    'INSERT INTO usuario (id, login, nome) VALUES ($1, $2, $3)',
    [id, login, name]
  )
}

/** Cria o usuário `userId` (padrão 1) se ainda não existir */
const createPriceLog = async ({
  productId,
  userId = 1,
  storeId = 1,
  changedAt,
  movementDate = changedAt.slice(0, 10),
  previousPrice,
  price,
  cost = '0',
  immediate = true,
  origin = 'ADMINISTRACAO PRECO'
}: PriceLogFixture) => {
  await fixtures!.query(
    `INSERT INTO usuario (id, login, nome) VALUES ($1, $2, $3)
     ON CONFLICT (id) DO NOTHING`,
    [userId, `USER${userId}`, `USUARIO ${userId}`]
  )
  await fixtures!.query(
    `INSERT INTO logpreco
       (id_loja, id_produto, id_usuario, datahora, datamovimento,
        precovendaanterior, precovenda, custocomimposto, imediato, observacao)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      storeId,
      productId,
      userId,
      changedAt,
      movementDate,
      previousPrice,
      price,
      cost,
      immediate,
      origin
    ]
  )
}

const createProduct = async ({
  id,
  description = `PRODUTO ${id}`,
  shortDescription = null,
  registeredAt,
  packagingTypeId = 0,
  codes = [],
  store = { price: '1.0000' }
}: ProductFixture) => {
  await fixtures!.query(
    `INSERT INTO produto (id, descricaocompleta, descricaoreduzida, id_tipoembalagem, datacadastro)
     VALUES ($1, $2, $3, $4, coalesce($5::timestamp, now()))`,
    [id, description, shortDescription, packagingTypeId, registeredAt ?? null]
  )
  for (const code of codes) {
    await fixtures!.query(
      `INSERT INTO produtoautomacao (id_produto, codigobarras, qtdembalagem, id_tipoembalagem)
       VALUES ($1, $2, $3, $4)`,
      [id, code.code, code.quantity ?? 1, code.packagingTypeId ?? 0]
    )
  }
  if (store) {
    await fixtures!.query(
      `INSERT INTO produtocomplemento
         (id_produto, id_loja, precovenda, precodiaseguinte, custocomimposto, id_situacaocadastro)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        store.storeId ?? 1,
        store.price,
        store.nextDayPrice === undefined ? store.price : store.nextDayPrice,
        store.cost ?? '0',
        store.active === false ? 0 : 1
      ]
    )
  }
}

/** Grava a nota com o XML de `buildNfeXml`; devolve o `notaentradanfe.id` */
const createIncomingInvoice = async ({
  storeId = 1,
  manifestationId = 2,
  entryDate,
  receivedAt,
  supplierId = 1,
  ...xmlFixture
}: IncomingInvoiceFixture): Promise<number> => {
  const xml = buildNfeXml(xmlFixture)
  const issuedAt = xmlFixture.issuedAt ?? '2026-12-01T09:35:37-03:00'
  const total = /<vNF>([^<]+)<\/vNF>/.exec(xml)![1]
  await fixtures!.query(
    `INSERT INTO fornecedor (id, razaosocial, nomefantasia, cnpj)
     VALUES ($1, 'DISTRIBUIDORA EXEMPLO LTDA', 'EXEMPLO', $2)
     ON CONFLICT (id) DO NOTHING`,
    [supplierId, xmlFixture.issuerCnpj ?? '11222333000181']
  )
  const { rows } = await fixtures!.query<{ id: number }>(
    `INSERT INTO notaentradanfe
       (id_loja, id_fornecedor, numeronota, dataentrada, xml, importado, chavenfe,
        datahorarecebimento, id_situacaomanifestacaonfe, serie, valortotal)
     VALUES ($1, $2, $3, $4, $5, false, $6, coalesce($7::timestamp, '1900-01-01'), $8, '', $9)
     RETURNING id`,
    [
      storeId,
      supplierId,
      xmlFixture.number ?? 1234,
      entryDate ?? issuedAt.slice(0, 10),
      xml,
      xmlFixture.accessKey,
      receivedAt ?? null,
      manifestationId,
      total
    ]
  )
  return rows[0].id
}

/** Lança a nota no VR (`notaentrada`) */
const createInvoiceEntry = async (
  accessKey: string,
  {
    storeId = 1,
    finalized = true,
    entryDate = '2026-12-02',
    total = '1245.00'
  }: {
    storeId?: number
    finalized?: boolean
    entryDate?: string
    total?: string
  } = {}
) => {
  await fixtures!.query(
    `INSERT INTO fornecedor (id, razaosocial, nomefantasia, cnpj)
     VALUES (1, 'DISTRIBUIDORA EXEMPLO LTDA', 'EXEMPLO', 11222333000181)
     ON CONFLICT (id) DO NOTHING`
  )
  await fixtures!.query(
    `INSERT INTO notaentrada (id_loja, numeronota, id_fornecedor, dataentrada, id_situacaonotaentrada, chavenfe, valortotal)
     VALUES ($1, 1, 1, $2, $3, $4, $5)`,
    [storeId, entryDate, finalized ? 1 : 0, accessKey, total]
  )
}

const createInvoiceEvent = async (
  invoiceId: number,
  code: number,
  occurredAt: string,
  protocol: string | null = null
) => {
  await fixtures!.query(
    `INSERT INTO notaentradanfeevento (id_notaentradanfe, id_tipoevento, numeroprotocolo, datahoraevento)
     VALUES ($1, $2, $3, $4)`,
    [invoiceId, code, protocol, occurredAt]
  )
}

/** Liga o código do produto no fornecedor (`cProd`) ao produto do VR */
const createSupplierProduct = async ({
  productId,
  supplierId = 1,
  code,
  packageQuantity = 1,
  extraCode
}: {
  productId: number
  supplierId?: number
  code: string
  packageQuantity?: number
  extraCode?: { code: string; packageQuantity: number }
}) => {
  const { rows } = await fixtures!.query<{ id: number }>(
    `INSERT INTO produtofornecedor (id_produto, id_fornecedor, codigoexterno, qtdembalagem)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [productId, supplierId, code, packageQuantity]
  )
  if (extraCode) {
    await fixtures!.query(
      `INSERT INTO produtofornecedorcodigoexterno (id_produtofornecedor, codigoexterno, qtdembalagem)
       VALUES ($1, $2, $3)`,
      [rows[0].id, extraCode.code, extraCode.packageQuantity]
    )
  }
}

/** Instância de um provider da aplicação (ex.: para `jest.spyOn`) */
const get = <T>(token: new (...args: never[]) => T): T =>
  moduleFixture!.get<T>(token)

const orchestrator = {
  initializeApp,
  closeApp,
  clearDatabase,
  createProduct,
  createUser,
  createPriceLog,
  createIncomingInvoice,
  createInvoiceEntry,
  createInvoiceEvent,
  createSupplierProduct,
  get
}

export default orchestrator

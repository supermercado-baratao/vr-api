import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test, TestingModule } from '@nestjs/testing'
import { Pool } from 'pg'

import { AppModule } from '@/app.module'
import { createFastifyAdapter, setupApp } from '@/app.setup'

/** Produto a criar no banco de testes; `store: null` cria sem cadastro na loja */
export type ProductFixture = {
  id: number
  description?: string
  shortDescription?: string | null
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
    'TRUNCATE produtocomplemento, produtoautomacao, produto RESTART IDENTITY'
  )
}

const createProduct = async ({
  id,
  description = `PRODUTO ${id}`,
  shortDescription = null,
  packagingTypeId = 0,
  codes = [],
  store = { price: '1.0000' }
}: ProductFixture) => {
  await fixtures!.query(
    `INSERT INTO produto (id, descricaocompleta, descricaoreduzida, id_tipoembalagem)
     VALUES ($1, $2, $3, $4)`,
    [id, description, shortDescription, packagingTypeId]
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

/** Instância de um provider da aplicação (ex.: para `jest.spyOn`) */
const get = <T>(token: new (...args: never[]) => T): T =>
  moduleFixture!.get<T>(token)

const orchestrator = {
  initializeApp,
  closeApp,
  clearDatabase,
  createProduct,
  get
}

export default orchestrator

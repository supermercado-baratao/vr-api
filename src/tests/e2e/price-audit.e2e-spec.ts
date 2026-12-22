import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { PriceAuditRepository } from '@/modules/price-audit/price-audit.repository'
import {
  NewProductsAudit,
  PriceAudit,
  PriceAuditReason,
  PriceAuditStatus
} from '@/modules/price-audit/price-audit.types'
import orchestrator, { API_KEYS } from '@/tests/orchestrator'

let app: NestFastifyApplication | null = null

const DAY = '2026-12-21'

const audit = (query = `?date=${DAY}`) =>
  app!.inject({
    method: 'GET',
    url: `/price-audit${query}`,
    headers: { Authorization: `Bearer ${API_KEYS.sbInstagram}` }
  })

const getAudit = async (query?: string) => {
  const response = await audit(query)
  expect(response.statusCode).toBe(200)
  return response.json<PriceAudit>()
}

const auditNewProducts = (query = `?date=${DAY}`) =>
  app!.inject({
    method: 'GET',
    url: `/price-audit/new-products${query}`,
    headers: { Authorization: `Bearer ${API_KEYS.sbInstagram}` }
  })

const getNewProducts = async (query?: string) => {
  const response = await auditNewProducts(query)
  expect(response.statusCode).toBe(200)
  return response.json<NewProductsAudit>()
}

describe('Price audit', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  describe('Audit the price changes of a day (GET /price-audit)', () => {
    it('Flags the coffee typed as 0,03 and tells it was fixed', async () => {
      await orchestrator.createProduct({
        id: 845,
        description: 'CAFE LOSANGO 250G ALMOFADA TORRADO MOIDO',
        store: { price: '8.9800', cost: '8.0000' }
      })
      await orchestrator.createUser(3, 'CARLOS', 'CARLOS LIMA')
      await orchestrator.createPriceLog({
        productId: 845,
        changedAt: `${DAY} 09:42:08`,
        previousPrice: '9.75',
        price: '8.98',
        cost: '8.0000'
      })
      await orchestrator.createPriceLog({
        productId: 845,
        userId: 3,
        changedAt: `${DAY} 10:38:05`,
        previousPrice: '9.75',
        price: '0.03',
        cost: '8.0000'
      })

      const { date, summary, changes, scheduled } = await getAudit()

      expect(date).toBe(DAY)
      expect(summary).toEqual({ critical: 1, warning: 0, ok: 1 })
      expect(scheduled).toEqual([])
      expect(changes).toHaveLength(2)
      expect(changes[0]).toEqual({
        id: 2,
        changedAt: `${DAY}T10:38:05`,
        immediate: true,
        origin: 'ADMINISTRACAO PRECO',
        user: { id: 3, login: 'CARLOS', name: 'CARLOS LIMA' },
        product: {
          id: 845,
          description: 'CAFE LOSANGO 250G ALMOFADA TORRADO MOIDO',
          unit: 'UN'
        },
        previousPriceInCents: 975,
        priceInCents: 3,
        costInCents: 800,
        status: PriceAuditStatus.Critical,
        reasons: [
          PriceAuditReason.NearZeroPrice,
          PriceAuditReason.SharpDrop,
          PriceAuditReason.BelowCost
        ],
        variationPercent: -99.7,
        marginPercent: -26566.7,
        current: {
          priceInCents: 898,
          nextDayPriceInCents: 898,
          costInCents: 800
        }
      })
      expect(changes[1]).toMatchObject({
        id: 1,
        status: PriceAuditStatus.Ok,
        variationPercent: -7.9,
        marginPercent: 10.9
      })
    })

    it('Sorts by severity, then from the latest', async () => {
      await orchestrator.createProduct({ id: 1 })
      for (const [time, price] of [
        ['08:00:00', '9.00'],
        ['09:00:00', '0.50'],
        ['10:00:00', '6.00'],
        ['11:00:00', '0.40']
      ]) {
        await orchestrator.createPriceLog({
          productId: 1,
          changedAt: `${DAY} ${time}`,
          previousPrice: '10.00',
          price
        })
      }

      const { summary, changes } = await getAudit()

      expect(summary).toEqual({ critical: 2, warning: 1, ok: 1 })
      expect(changes.map(({ id }) => id)).toEqual([4, 2, 3, 1])
    })

    it('Audits the next day price, logged and scheduled', async () => {
      await orchestrator.createProduct({
        id: 1,
        store: { price: '8.98', nextDayPrice: '0.30', cost: '8.00' }
      })
      await orchestrator.createProduct({
        id: 2,
        store: { price: '5.00', nextDayPrice: '4.50' }
      })
      await orchestrator.createProduct({
        id: 3,
        store: { price: '5.00', nextDayPrice: '0.10', active: false }
      })
      await orchestrator.createProduct({
        id: 4,
        store: { price: '5.00', nextDayPrice: null }
      })
      await orchestrator.createProduct({
        id: 5,
        store: { price: '5.00', nextDayPrice: '0.10', storeId: 2 }
      })
      await orchestrator.createPriceLog({
        productId: 1,
        changedAt: `${DAY} 10:53:14`,
        previousPrice: '8.98',
        price: '0.30',
        cost: '8.00',
        immediate: false
      })

      const { changes, scheduled } = await getAudit()

      expect(changes).toMatchObject([
        { immediate: false, status: PriceAuditStatus.Critical }
      ])
      expect(scheduled).toEqual([
        {
          product: { id: 1, description: 'PRODUTO 1', unit: 'UN' },
          priceInCents: 898,
          nextDayPriceInCents: 30,
          costInCents: 800,
          status: PriceAuditStatus.Critical,
          reasons: [PriceAuditReason.SharpDrop, PriceAuditReason.BelowCost],
          variationPercent: -96.7,
          marginPercent: -2566.7
        },
        {
          product: { id: 2, description: 'PRODUTO 2', unit: 'UN' },
          priceInCents: 500,
          nextDayPriceInCents: 450,
          costInCents: null,
          status: PriceAuditStatus.Ok,
          reasons: [],
          variationPercent: -10,
          marginPercent: null
        }
      ])
    })

    it('Treats a new product as having no previous price', async () => {
      await orchestrator.createProduct({ id: 1, store: null })
      await orchestrator.createPriceLog({
        productId: 1,
        changedAt: `${DAY} 14:38:41`,
        previousPrice: '0.00',
        price: '46.98',
        cost: '29.80',
        origin: 'CADASTRO PRODUTO'
      })

      const { changes } = await getAudit()

      expect(changes).toMatchObject([
        {
          origin: 'CADASTRO PRODUTO',
          previousPriceInCents: null,
          variationPercent: null,
          status: PriceAuditStatus.Ok,
          current: null
        }
      ])
    })

    it('Only lists the day and the store', async () => {
      await orchestrator.createProduct({ id: 1 })
      await orchestrator.createPriceLog({
        productId: 1,
        changedAt: '2026-12-20 23:59:59',
        previousPrice: '10.00',
        price: '0.01'
      })
      await orchestrator.createPriceLog({
        productId: 1,
        storeId: 2,
        changedAt: `${DAY} 10:00:00`,
        previousPrice: '10.00',
        price: '0.01'
      })
      await orchestrator.createPriceLog({
        productId: 1,
        changedAt: `${DAY} 23:59:59`,
        movementDate: '2026-12-22',
        previousPrice: '10.00',
        price: '0.01'
      })

      expect((await getAudit()).changes).toEqual([])
      expect((await getAudit('?date=2026-12-20')).changes).toHaveLength(1)
      expect((await getAudit('?date=2026-12-22')).changes).toHaveLength(1)
    })

    it('Defaults to today in the ERP clock', async () => {
      jest
        .spyOn(orchestrator.get(PriceAuditRepository), 'findToday')
        .mockResolvedValue('2026-12-20')

      expect((await getAudit('')).date).toBe('2026-12-20')
    })

    it('Rejects an invalid date', async () => {
      for (const date of ['21/12/2026', '2026-12-32', '2026-2-1', 'hoje']) {
        const response = await audit(`?date=${date}`)
        expect({ date, statusCode: response.statusCode }).toEqual({
          date,
          statusCode: 400
        })
      }
    })

    it('Requires an API key', async () => {
      const response = await app!.inject({
        method: 'GET',
        url: '/price-audit'
      })
      expect(response.statusCode).toBe(401)
    })
  })

  describe('Audit the products registered on a day (GET /price-audit/new-products)', () => {
    it('Lists the products of the day with who gave the first price', async () => {
      await orchestrator.createUser(3, 'CARLOS', 'CARLOS LIMA')
      await orchestrator.createProduct({
        id: 79,
        description: 'ARROZ TIPO 1 5KG',
        registeredAt: `${DAY} 09:12:40`,
        store: { price: '24.90', cost: '18.30' }
      })
      await orchestrator.createPriceLog({
        productId: 79,
        userId: 3,
        changedAt: `${DAY} 09:13:02`,
        previousPrice: '0.00',
        price: '24.90',
        cost: '18.30',
        origin: 'CADASTRO PRODUTO'
      })
      // Um reajuste depois do cadastro não muda quem cadastrou
      await orchestrator.createPriceLog({
        productId: 79,
        userId: 4,
        changedAt: `${DAY} 11:00:00`,
        previousPrice: '24.90',
        price: '23.90'
      })

      const { date, summary, products } = await getNewProducts()

      expect(date).toBe(DAY)
      expect(summary).toEqual({ critical: 0, warning: 0, ok: 1 })
      expect(products).toEqual([
        {
          product: { id: 79, description: 'ARROZ TIPO 1 5KG', unit: 'UN' },
          registeredAt: `${DAY}T09:12:40`,
          registeredBy: { id: 3, login: 'CARLOS', name: 'CARLOS LIMA' },
          active: true,
          priceInCents: 2490,
          nextDayPriceInCents: 2490,
          costInCents: 1830,
          status: PriceAuditStatus.Ok,
          reasons: [],
          variationPercent: null,
          marginPercent: 26.5
        }
      ])
    })

    it('Flags a product registered without a price or below cost', async () => {
      await orchestrator.createProduct({
        id: 1,
        registeredAt: `${DAY} 08:00:00`,
        store: { price: '0', cost: '3.00' }
      })
      await orchestrator.createProduct({
        id: 2,
        registeredAt: `${DAY} 09:00:00`,
        store: { price: '6.90', cost: '7.20', active: false }
      })
      await orchestrator.createProduct({
        id: 3,
        registeredAt: `${DAY} 10:00:00`,
        store: { price: '5.00' }
      })

      const { summary, products } = await getNewProducts()

      expect(summary).toEqual({ critical: 1, warning: 1, ok: 1 })
      expect(products).toMatchObject([
        {
          product: { id: 1 },
          registeredBy: null,
          priceInCents: 0,
          status: PriceAuditStatus.Critical,
          reasons: [PriceAuditReason.NearZeroPrice, PriceAuditReason.BelowCost],
          marginPercent: null
        },
        {
          product: { id: 2 },
          active: false,
          status: PriceAuditStatus.Warning,
          reasons: [PriceAuditReason.BelowCost],
          marginPercent: -4.3
        },
        { product: { id: 3 }, costInCents: null, status: PriceAuditStatus.Ok }
      ])
    })

    it('Only lists the day and the products in the store', async () => {
      await orchestrator.createProduct({
        id: 1,
        registeredAt: '2026-12-20 23:59:59'
      })
      await orchestrator.createProduct({
        id: 2,
        registeredAt: `${DAY} 00:00:00`
      })
      await orchestrator.createProduct({
        id: 3,
        registeredAt: `${DAY} 23:59:59`
      })
      await orchestrator.createProduct({
        id: 4,
        registeredAt: '2026-12-22 00:00:00'
      })
      await orchestrator.createProduct({
        id: 5,
        registeredAt: `${DAY} 12:00:00`,
        store: null
      })
      await orchestrator.createProduct({
        id: 6,
        registeredAt: `${DAY} 12:00:00`,
        store: { price: '5.00', storeId: 2 }
      })

      const { products } = await getNewProducts()

      expect(products.map(({ product }) => product.id)).toEqual([3, 2])
    })

    it('Defaults to today in the ERP clock', async () => {
      jest
        .spyOn(orchestrator.get(PriceAuditRepository), 'findToday')
        .mockResolvedValue('2026-12-20')

      expect((await getNewProducts('')).date).toBe('2026-12-20')
    })

    it('Rejects an invalid date and requires an API key', async () => {
      expect((await auditNewProducts('?date=2026-12-32')).statusCode).toBe(400)
      const response = await app!.inject({
        method: 'GET',
        url: '/price-audit/new-products'
      })
      expect(response.statusCode).toBe(401)
    })
  })
})

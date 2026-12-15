import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { OfferStatus } from '@/modules/offer/offer.types'
import orchestrator, { API_KEYS } from '@/tests/orchestrator'

type CodeResult = {
  code: string
  status: OfferStatus
  checkDigitValid: boolean
  match: { matchedBy: string; product: { id: number } } | null
  suggestions: { code: string; product: { id: number } }[]
}

type ItemResult = {
  description?: string
  codes: string[]
  priceInCents: number
  status: OfferStatus
  results: CodeResult[]
}

type OfferValidation = {
  summary: Record<OfferStatus, number>
  items: ItemResult[]
}

let app: NestFastifyApplication | null = null

const validate = (body: unknown) =>
  app!.inject({
    method: 'POST',
    url: '/offers/validate',
    body: body as Record<string, unknown>,
    headers: { Authorization: `Bearer ${API_KEYS.sbInstagram}` }
  })

const validateItems = async (
  items: { codes: string[]; priceInCents: number; description?: string }[]
) => {
  const response = await validate({ items })
  expect(response.statusCode).toBe(200)
  return response.json<OfferValidation>()
}

/** Status de um código avulso com o preço da oferta */
const getStatus = async (code: string, priceInCents: number) => {
  const { items } = await validateItems([{ codes: [code], priceInCents }])
  return items[0].results[0].status
}

describe('Offer', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  describe('Validate an offer (POST /offers/validate)', () => {
    it('Each status', async () => {
      await orchestrator.createProduct({
        id: 1,
        codes: [{ code: '7890000000017' }],
        store: { price: '24.90', cost: '18.30' }
      })
      await orchestrator.createProduct({
        id: 2,
        codes: [{ code: '7890000000024' }],
        store: { price: '7.98', nextDayPrice: '6.98' }
      })
      await orchestrator.createProduct({
        id: 3,
        codes: [{ code: '7890000000031' }],
        store: { price: '2.49', cost: '2.70' }
      })
      await orchestrator.createProduct({
        id: 4,
        codes: [{ code: '7890000000048' }],
        store: { price: '5.99', active: false }
      })
      await orchestrator.createProduct({
        id: 5,
        codes: [{ code: '7890000000055' }],
        store: null
      })

      expect(await getStatus('7890000000017', 2490)).toBe(OfferStatus.Ok)
      expect(await getStatus('7890000000017', 2390)).toBe(
        OfferStatus.PriceMismatch
      )
      expect(await getStatus('7890000000024', 798)).toBe(
        OfferStatus.NextDayPriceDiffers
      )
      expect(await getStatus('7890000000031', 249)).toBe(OfferStatus.BelowCost)
      expect(await getStatus('7890000000048', 599)).toBe(OfferStatus.Inactive)
      expect(await getStatus('7890000000055', 100)).toBe(OfferStatus.NotInStore)
      expect(await getStatus('7890000000062', 100)).toBe(OfferStatus.NotFound)
      // Código interno (id do produto) sem código de barras
      expect(await getStatus('5', 100)).toBe(OfferStatus.NotInStore)
    })

    it('Gives each item the worst status of its codes, in the order sent', async () => {
      await orchestrator.createProduct({
        id: 1,
        description: 'SABONETE ERVA DOCE',
        codes: [{ code: '7890000000017' }],
        store: { price: '2.49' }
      })
      await orchestrator.createProduct({
        id: 2,
        description: 'SABONETE LAVANDA',
        codes: [{ code: '7890000000024' }],
        store: { price: '2.69' }
      })

      const validation = await validateItems([
        {
          description: 'Sabonete 85g',
          codes: ['7890000000017', '7890000000024'],
          priceInCents: 249
        },
        { codes: ['7890000000017'], priceInCents: 249 }
      ])

      expect(validation.summary).toEqual({
        not_found: 0,
        not_in_store: 0,
        inactive: 0,
        price_mismatch: 1,
        next_day_price_differs: 0,
        below_cost: 0,
        ok: 1
      })
      const [group, single] = validation.items
      expect(group).toMatchObject({
        description: 'Sabonete 85g',
        codes: ['7890000000017', '7890000000024'],
        priceInCents: 249,
        status: OfferStatus.PriceMismatch
      })
      expect(group.results.map(({ code, status }) => [code, status])).toEqual([
        ['7890000000017', OfferStatus.Ok],
        ['7890000000024', OfferStatus.PriceMismatch]
      ])
      expect(group.results[1].match).toMatchObject({
        matchedBy: 'barcode',
        product: { id: 2, description: 'SABONETE LAVANDA' }
      })
      expect(single.status).toBe(OfferStatus.Ok)
    })

    it('Suggests barcodes one digit away for a wrong check digit', async () => {
      await orchestrator.createProduct({
        id: 1,
        codes: [{ code: '7890000000017' }],
        store: { price: '1.00' }
      })
      // Um id parecido não é sugerido: só códigos de barras
      await orchestrator.createProduct({ id: 78900000 })

      const { items } = await validateItems([
        { codes: ['7890000000018'], priceInCents: 100 },
        { codes: ['7890000000093'], priceInCents: 100 },
        { codes: ['78900001'], priceInCents: 100 }
      ])

      expect(items.map(({ results: [result] }) => result)).toEqual([
        {
          code: '7890000000018',
          status: OfferStatus.NotFound,
          checkDigitValid: false,
          match: null,
          suggestions: [
            {
              code: '7890000000017',
              product: expect.objectContaining({ id: 1 }) as unknown
            }
          ]
        },
        {
          code: '7890000000093',
          status: OfferStatus.NotFound,
          checkDigitValid: true,
          match: null,
          suggestions: []
        },
        {
          code: '78900001',
          status: OfferStatus.NotFound,
          checkDigitValid: false,
          match: null,
          suggestions: []
        }
      ])
    })

    it('With invalid body', async () => {
      const cases: [unknown, string[]][] = [
        [
          {},
          [
            'items must contain no more than 500 elements',
            'items should not be empty',
            'items must be an array'
          ]
        ],
        [{ items: [] }, ['items should not be empty']],
        [
          { items: [{ codes: ['789a'], priceInCents: -1 }] },
          [
            'items.0.each value in codes must have from 1 to 14 digits',
            'items.0.priceInCents must not be less than 0'
          ]
        ],
        [
          { items: [{ codes: [], priceInCents: 1.5 }] },
          [
            'items.0.codes should not be empty',
            'items.0.priceInCents must be an integer number'
          ]
        ],
        [
          { items: [{ codes: ['1'], priceInCents: 1, price: '1,00' }] },
          ['items.0.property price should not exist']
        ]
      ]
      for (const [body, message] of cases) {
        const response = await validate(body)
        expect({ body, statusCode: response.statusCode }).toEqual({
          body,
          statusCode: 400
        })
        expect(response.json<{ message: string[] }>().message).toEqual(message)
      }
    })
  })
})

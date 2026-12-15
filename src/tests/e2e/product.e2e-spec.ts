import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from '@/common/dto'
import {
  Product,
  ProductMatch,
  ProductMatchType
} from '@/modules/product/product.types'
import orchestrator, { API_KEYS } from '@/tests/orchestrator'

let app: NestFastifyApplication | null = null

const request = (url: string) =>
  app!.inject({
    method: 'GET',
    url,
    headers: { Authorization: `Bearer ${API_KEYS.sbInstagram}` }
  })

const UN = 0
const KG = 4
const FD = 5

const soda: Product = {
  id: 1003,
  description: 'REFRIGERANTE COLA 2L',
  shortDescription: 'REFRIG COLA 2L',
  unit: 'UN',
  codes: [
    { code: '7890000000031', unit: 'UN', quantity: 1 },
    { code: '17890000000038', unit: 'FD', quantity: 6 }
  ],
  store: {
    active: true,
    priceInCents: 949,
    nextDayPriceInCents: 899,
    costInCents: 675
  }
}

const createSoda = () =>
  orchestrator.createProduct({
    id: soda.id,
    description: soda.description,
    shortDescription: soda.shortDescription,
    packagingTypeId: UN,
    codes: [
      { code: '17890000000038', quantity: 6, packagingTypeId: FD },
      { code: '7890000000031', quantity: 1, packagingTypeId: UN }
    ],
    store: {
      price: '9.4900',
      nextDayPrice: '8.99',
      cost: '6.7512'
    }
  })

describe('Product', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  describe('Get a product by code (GET /products/codes/:code)', () => {
    it('By barcode, with the codes from the smallest packaging', async () => {
      await createSoda()

      const response = await request('/products/codes/7890000000031')
      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({
        matchedBy: ProductMatchType.Barcode,
        matchedCode: soda.codes[0],
        product: soda
      } satisfies ProductMatch)
    })

    it('By the barcode of a larger packaging', async () => {
      await createSoda()

      const response = await request('/products/codes/17890000000038')
      expect(response.statusCode).toBe(200)
      expect(response.json<ProductMatch>().matchedCode).toEqual({
        code: '17890000000038',
        unit: 'FD',
        quantity: 6
      })
    })

    it('By a scale code registered as barcode', async () => {
      await orchestrator.createProduct({
        id: 38,
        description: 'CARNE BOVINA PATINHO KG',
        packagingTypeId: KG,
        codes: [{ code: '38', packagingTypeId: KG }],
        store: { price: '39.90' }
      })

      const response = await request('/products/codes/38')
      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({
        matchedBy: 'barcode',
        matchedCode: { code: '38', unit: 'KG', quantity: 1 },
        product: { id: 38, unit: 'KG', store: { priceInCents: 3990 } }
      })
    })

    it('By the product id when no barcode matches', async () => {
      await orchestrator.createProduct({ id: 555 })

      const response = await request('/products/codes/555')
      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({
        matchedBy: 'id',
        matchedCode: null,
        product: { id: 555, codes: [] }
      })
    })

    it('Prefers the barcode over the product id', async () => {
      await orchestrator.createProduct({ id: 77 })
      await orchestrator.createProduct({ id: 1, codes: [{ code: '77' }] })

      const response = await request('/products/codes/77')
      expect(response.json()).toMatchObject({
        matchedBy: 'barcode',
        product: { id: 1 }
      })
    })

    it('Ignores leading zeros, like the numeric barcode in the ERP', async () => {
      await createSoda()

      const response = await request('/products/codes/07890000000031')
      expect(response.statusCode).toBe(200)
      expect(response.json<ProductMatch>().product.id).toBe(soda.id)
    })

    it('Without store registration', async () => {
      await orchestrator.createProduct({
        id: 10,
        codes: [{ code: '7890000000017' }],
        store: null
      })
      await orchestrator.createProduct({
        id: 11,
        codes: [{ code: '7890000000024' }],
        store: { storeId: 2, price: '5.00' }
      })

      for (const code of ['7890000000017', '7890000000024']) {
        const response = await request(`/products/codes/${code}`)
        expect(response.statusCode).toBe(200)
        expect(response.json<ProductMatch>().product.store).toBeNull()
      }
    })

    it('Inactive, with prices rounded to cents', async () => {
      await orchestrator.createProduct({
        id: 12,
        codes: [{ code: '7890000000048' }],
        store: {
          price: '2.4950',
          nextDayPrice: null,
          cost: '0',
          active: false
        }
      })

      const response = await request('/products/codes/7890000000048')
      expect(response.json<ProductMatch>().product.store).toEqual({
        active: false,
        priceInCents: 250,
        nextDayPriceInCents: null,
        costInCents: 0
      })
    })

    it('With no product', async () => {
      await createSoda()

      for (const code of ['7890000000099', '999999999', '1003000']) {
        const response = await request(`/products/codes/${code}`)
        expect(response.statusCode).toBe(404)
        expect(response.json()).toEqual({
          message: 'Product not found',
          error: 'Not Found',
          statusCode: 404
        })
      }
    })

    it('With invalid code', async () => {
      for (const code of ['abc', '789-1', '1'.repeat(15), '1.5']) {
        const response = await request(`/products/codes/${code}`)
        expect({ code, statusCode: response.statusCode }).toEqual({
          code,
          statusCode: 400
        })
        expect(response.json()).toEqual({
          message: ['code must have from 1 to 14 digits'],
          error: 'Bad Request',
          statusCode: 400
        })
      }
    })
  })

  describe('Search products (GET /products)', () => {
    type ProductPage = { data: Product[]; nextCursor: string | null }

    const getPage = async (query: string = '') => {
      const response = await request(`/products${query}`)
      expect(response.statusCode).toBe(200)
      return response.json<ProductPage>()
    }

    const getIds = async (query: string) =>
      (await getPage(query)).data.map(({ id }) => id)

    const createProducts = async (descriptions: string[]) => {
      for (const [index, description] of descriptions.entries()) {
        await orchestrator.createProduct({ id: index + 1, description })
      }
    }

    it('With no products', async () => {
      expect(await getPage()).toEqual({ data: [], nextCursor: null })
    })

    it('Every word in any order, case-insensitive', async () => {
      await createProducts([
        'ARROZ TIPO 1 5KG MARCA A',
        'ARROZ INTEGRAL 1KG MARCA B',
        'FEIJAO CARIOCA 5KG MARCA A',
        'ARROZ PARBOILIZADO 5KG MARCA C'
      ])

      expect(await getIds('?search=arroz')).toEqual([1, 2, 4])
      expect(await getIds('?search=5kg%20arroz')).toEqual([1, 4])
      expect(await getIds('?search=%20%20marca%20%20a%20')).toEqual([
        1, 2, 3, 4
      ])
      expect(await getIds('?search=marca%20a%20feijao')).toEqual([3])
      expect(await getIds('?search=macarrao')).toEqual([])
    })

    it('Takes % and _ literally', async () => {
      await createProducts(['DESINFETANTE 50% OFF', 'DESINFETANTE 500ML'])

      expect(await getIds('?search=50%25')).toEqual([1])
      expect(await getIds('?search=50_')).toEqual([])
    })

    it('By id, with the default limit', async () => {
      await createProducts(
        Array.from({ length: DEFAULT_PAGE_LIMIT + 1 }, () => 'SABONETE')
      )

      const page = await getPage()
      expect(page.data.map(({ id }) => id)).toEqual(
        Array.from({ length: DEFAULT_PAGE_LIMIT }, (_, index) => index + 1)
      )
      expect(page.nextCursor).toEqual(expect.any(String))
    })

    it('Walks through all the pages with the cursor', async () => {
      await createProducts([
        'SABONETE A',
        'SHAMPOO',
        'SABONETE B',
        'SABONETE C'
      ])

      const first = await getPage('?search=sabonete&limit=2')
      const last = await getPage(
        `?search=sabonete&limit=2&cursor=${first.nextCursor}`
      )

      expect(first.data.map(({ id }) => id)).toEqual([1, 3])
      expect(last.data.map(({ id }) => id)).toEqual([4])
      expect(last.nextCursor).toBeNull()
    })

    it('With invalid query', async () => {
      const encode = (value: unknown) =>
        Buffer.from(JSON.stringify(value)).toString('base64url')

      for (const query of [
        'limit=0',
        `limit=${MAX_PAGE_LIMIT + 1}`,
        'limit=abc',
        'cursor=invalid',
        `cursor=${encode({ id: '10' })}`,
        `cursor=${encode({ id: -1 })}`,
        `cursor=${encode({ id: 1.5 })}`,
        `search=${'a'.repeat(101)}`,
        'unknown=1'
      ]) {
        const response = await request(`/products?${query}`)
        expect({ query, statusCode: response.statusCode }).toEqual({
          query,
          statusCode: 400
        })
      }
    })
  })
})

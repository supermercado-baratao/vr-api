import { NestFastifyApplication } from '@nestjs/platform-fastify'

import orchestrator, { API_KEYS } from '@/tests/orchestrator'

let app: NestFastifyApplication | null = null

const unauthorized = {
  message: 'Unauthorized',
  error: 'Unauthorized',
  statusCode: 401
}

const getProduct = (authorization?: string) =>
  app!.inject({
    method: 'GET',
    url: '/products/codes/7890000000017',
    headers: authorization ? { authorization } : {}
  })

describe('Auth (API keys)', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
    await orchestrator.createProduct({
      id: 1,
      codes: [{ code: '7890000000017' }]
    })
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  it('Rejects a request without the Authorization header', async () => {
    const response = await getProduct()
    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual(unauthorized)
  })

  it('Rejects an unknown key', async () => {
    const response = await getProduct(`Bearer ${'x'.repeat(40)}`)
    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual(unauthorized)
  })

  it('Rejects a known key with another scheme or a part of it', async () => {
    for (const authorization of [
      `Basic ${API_KEYS.sbInstagram}`,
      API_KEYS.sbInstagram,
      `Bearer ${API_KEYS.sbInstagram.slice(0, -1)}`,
      `Bearer sb-instagram:${API_KEYS.sbInstagram}`,
      'Bearer '
    ]) {
      const response = await getProduct(authorization)
      expect({ authorization, statusCode: response.statusCode }).toEqual({
        authorization,
        statusCode: 401
      })
    }
  })

  it('Accepts the key of each client', async () => {
    for (const key of Object.values(API_KEYS)) {
      const response = await getProduct(`Bearer ${key}`)
      expect(response.statusCode).toBe(200)
    }
  })

  it('Keeps the health check public', async () => {
    const response = await app!.inject({ method: 'GET', url: '/health' })
    expect(response.statusCode).toBe(200)
  })
})

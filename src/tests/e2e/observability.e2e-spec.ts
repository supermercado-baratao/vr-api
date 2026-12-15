import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { PinoLogger } from 'nestjs-pino'

import { Database } from '@/common/database/database'
import { REQUEST_ID_HEADER } from '@/common/logging/request-id'
import { ProductService } from '@/modules/product/product.service'
import orchestrator, { API_KEYS } from '@/tests/orchestrator'

const UUID = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/

let app: NestFastifyApplication | null = null

describe('Observability', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  describe('Health check (GET /health)', () => {
    it('Is public and reports the VR database as up', async () => {
      const response = await app!.inject({ method: 'GET', url: '/health' })
      expect(response.statusCode).toBe(200)
      const vr = {
        status: 'up',
        responseTime: expect.any(Number) as number
      }
      expect(response.json()).toEqual({
        status: 'ok',
        info: { vr },
        error: {},
        details: { vr }
      })
    })

    it('Responds 503 when the VR database is down', async () => {
      const query = jest
        .spyOn(orchestrator.get(Database), 'query')
        .mockRejectedValueOnce(new Error('connect ECONNREFUSED'))
      try {
        const response = await app!.inject({ method: 'GET', url: '/health' })
        expect(response.statusCode).toBe(503)
        expect(response.json()).toMatchObject({
          status: 'error',
          error: { vr: { status: 'down' } }
        })
      } finally {
        query.mockRestore()
      }
    })

    it('Is not rate limited', async () => {
      const limit = Number(process.env.THROTTLE_LIMIT ?? 100)
      const statusCodes = new Set<number>()
      for (let i = 0; i <= limit; i++) {
        const response = await app!.inject({ method: 'GET', url: '/health' })
        statusCodes.add(response.statusCode)
      }
      expect([...statusCodes]).toEqual([200])
    })
  })

  describe('Correlation id (X-Request-Id)', () => {
    it('Generates one when the request has none', async () => {
      const response = await app!.inject({ method: 'GET', url: '/health' })
      expect(response.headers[REQUEST_ID_HEADER]).toMatch(UUID)
    })

    it('Reuses a valid one sent by the client', async () => {
      const requestId = 'sb-instagram-7f3c2a.1'
      const response = await app!.inject({
        method: 'GET',
        url: '/health',
        headers: { [REQUEST_ID_HEADER]: requestId }
      })
      expect(response.headers[REQUEST_ID_HEADER]).toBe(requestId)
    })

    it('Replaces an invalid one sent by the client', async () => {
      for (const requestId of ['a'.repeat(129), 'id with spaces', 'id\u0007']) {
        const response = await app!.inject({
          method: 'GET',
          url: '/health',
          headers: { [REQUEST_ID_HEADER]: requestId }
        })
        expect(response.headers[REQUEST_ID_HEADER]).toMatch(UUID)
      }
    })

    it('Is returned on error responses', async () => {
      const response = await app!.inject({
        method: 'GET',
        url: '/products/codes/1'
      })
      expect(response.statusCode).toBe(401)
      expect(response.headers[REQUEST_ID_HEADER]).toMatch(UUID)
    })
  })

  describe('Unexpected errors', () => {
    it('Respond 500 without internal details and are logged', async () => {
      const error = new Error('Sensitive internal detail')
      const getByCode = jest
        .spyOn(orchestrator.get(ProductService), 'getByCode')
        .mockRejectedValueOnce(error)
      const logError = jest.spyOn(PinoLogger.prototype, 'error')

      try {
        const response = await app!.inject({
          method: 'GET',
          url: '/products/codes/1',
          headers: { Authorization: `Bearer ${API_KEYS.sbInstagram}` }
        })

        expect(response.statusCode).toBe(500)
        expect(response.json()).toEqual({
          statusCode: 500,
          message: 'Internal server error',
          error: 'Internal Server Error'
        })
        expect(response.body).not.toContain(error.message)
        expect(response.headers[REQUEST_ID_HEADER]).toMatch(UUID)
        expect(logError).toHaveBeenCalledWith(
          { err: error },
          'Unhandled exception'
        )
      } finally {
        getByCode.mockRestore()
        logError.mockRestore()
      }
    })
  })
})

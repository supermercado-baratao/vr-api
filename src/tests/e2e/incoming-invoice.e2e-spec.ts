import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { IncomingInvoiceRepository } from '@/modules/incoming-invoice/incoming-invoice.repository'
import {
  IncomingInvoiceDetail,
  InvoiceDirection,
  InvoicePurpose,
  ManifestationStatus,
  PendingInvoices
} from '@/modules/incoming-invoice/incoming-invoice.types'
import orchestrator, { API_KEYS } from '@/tests/orchestrator'

let app: NestFastifyApplication | null = null

const TODAY = '2026-12-22'

/** Chave de acesso fictícia com o número `n` da nota */
const key = (n: number) =>
  `2926121122233300018155001${String(n).padStart(9, '0')}1000012345`

const get = (url: string) =>
  app!.inject({
    method: 'GET',
    url,
    headers: { Authorization: `Bearer ${API_KEYS.cotacoes}` }
  })

const getPending = async (query = '') => {
  const response = await get(`/incoming-invoices/pending${query}`)
  expect(response.statusCode).toBe(200)
  return response.json<PendingInvoices>()
}

describe('Incoming invoices', () => {
  beforeAll(async () => {
    app = await orchestrator.initializeApp()
  })

  beforeEach(async () => {
    await orchestrator.clearDatabase()
    jest
      .spyOn(orchestrator.get(IncomingInvoiceRepository), 'findToday')
      .mockResolvedValue(TODAY)
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await orchestrator.closeApp(app)
  })

  describe('List the pending invoices (GET /incoming-invoices/pending)', () => {
    it('Lists the invoices not entered and without a conclusive manifestation, oldest first', async () => {
      await orchestrator.createIncomingInvoice({
        accessKey: key(3),
        number: 3,
        issuedAt: '2026-12-20T08:00:00-03:00',
        receivedAt: '2026-12-20 08:10:00'
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(1),
        number: 1,
        issuedAt: '2026-11-10T17:21:00-03:00',
        manifestationId: 0
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(2),
        number: 2,
        issuedAt: '2026-11-22T10:00:00-03:00',
        manifestationId: null
      })
      // Lançada, desconhecida, não realizada ou confirmada: fora da lista
      await orchestrator.createIncomingInvoice({
        accessKey: key(10),
        number: 10
      })
      await orchestrator.createInvoiceEntry(key(10))
      await orchestrator.createIncomingInvoice({
        accessKey: key(11),
        manifestationId: 3
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(12),
        manifestationId: 4
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(13),
        manifestationId: 1
      })
      // De outra loja
      await orchestrator.createIncomingInvoice({
        accessKey: key(14),
        storeId: 2
      })

      const pending = await getPending()

      expect(pending).toMatchObject({
        since: '2026-01-01',
        today: TODAY,
        urgentAfterDays: 30,
        summary: { total: 3, urgent: 1, totalInCents: 3 * 124500 }
      })
      expect(pending.invoices.map((invoice) => invoice.number)).toEqual([
        1, 2, 3
      ])
      expect(pending.invoices[0]).toMatchObject({ ageInDays: 42, urgent: true })
      expect(pending.invoices[1]).toMatchObject({
        ageInDays: 30,
        urgent: false
      })
      expect(pending.invoices[2]).toEqual({
        accessKey: key(3),
        number: 3,
        series: '1',
        issuedAt: '2026-12-20T08:00:00-03:00',
        receivedAt: '2026-12-20T08:10:00',
        ageInDays: 2,
        urgent: false,
        operation: 'VENDA DE MERCADORIA',
        direction: InvoiceDirection.Exit,
        purpose: InvoicePurpose.Normal,
        supplier: {
          id: 1,
          document: '11222333000181',
          name: 'DISTRIBUIDORA EXEMPLO LTDA',
          tradeName: 'EXEMPLO'
        },
        totalInCents: 124500,
        manifestation: ManifestationStatus.Acknowledged
      })
    })

    it('Filters by the issue date in the XML, not by the ERP entry date', async () => {
      await orchestrator.createIncomingInvoice({
        accessKey: key(1),
        number: 1,
        issuedAt: '2025-12-31T23:00:00-03:00',
        entryDate: '2026-01-05'
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(2),
        number: 2,
        issuedAt: '2026-01-01T07:00:00-03:00',
        entryDate: '2025-12-30'
      })

      expect((await getPending()).invoices.map((i) => i.number)).toEqual([2])
      expect(
        (await getPending('?since=2025-12-01')).invoices.map((i) => i.number)
      ).toEqual([1, 2])
    })

    it('Rejects an invalid since', async () => {
      const response = await get('/incoming-invoices/pending?since=2026-13-01')
      expect(response.statusCode).toBe(400)
    })
  })

  describe('Get an invoice (GET /incoming-invoices/:accessKey)', () => {
    it('Returns the invoice read from the XML, with its events', async () => {
      const id = await orchestrator.createIncomingInvoice({
        accessKey: key(7),
        number: 7,
        issuedAt: '2026-11-01T09:00:00-03:00',
        installments: [
          { number: '001', dueDate: '2027-01-15', amount: '1245.00' }
        ]
      })
      await orchestrator.createInvoiceEvent(
        id,
        100,
        '2026-11-01 09:00:05',
        '129260000000001'
      )
      await orchestrator.createInvoiceEvent(
        id,
        210210,
        '2026-11-01 10:00:00',
        '129260000000002'
      )

      const response = await get(`/incoming-invoices/${key(7)}`)

      expect(response.statusCode).toBe(200)
      const detail = response.json<IncomingInvoiceDetail>()
      expect(detail).toMatchObject({
        accessKey: key(7),
        ageInDays: 51,
        urgent: true,
        pending: true,
        entry: null,
        manifestation: ManifestationStatus.Acknowledged,
        events: [
          {
            code: 100,
            description: 'AUTORIZADO O USO DA NFE',
            protocol: '129260000000001',
            occurredAt: '2026-11-01T09:00:05'
          },
          {
            code: 210210,
            description: 'CIÊNCIA DA EMISSÃO',
            protocol: '129260000000002',
            occurredAt: '2026-11-01T10:00:00'
          }
        ]
      })
      expect(detail.document).toMatchObject({
        accessKey: key(7),
        number: 7,
        issuer: { document: '11222333000181' },
        totals: { totalInCents: 124500 },
        billing: {
          installments: [
            { number: '001', dueDate: '2027-01-15', amountInCents: 124500 }
          ]
        }
      })
      expect(detail.document.items).toHaveLength(1)
    })

    it('Tells the invoice was entered, and then it is neither pending nor urgent', async () => {
      await orchestrator.createIncomingInvoice({
        accessKey: key(8),
        issuedAt: '2026-10-01T09:00:00-03:00'
      })
      await orchestrator.createInvoiceEntry(key(8), { finalized: false })

      const detail = (
        await get(`/incoming-invoices/${key(8)}`)
      ).json<IncomingInvoiceDetail>()

      expect(detail).toMatchObject({
        pending: false,
        urgent: false,
        entry: { id: 1, entryDate: '2026-12-02', finalized: false }
      })
    })

    it('Returns 404 for an unknown key and 400 for a malformed one', async () => {
      expect((await get(`/incoming-invoices/${key(99)}`)).statusCode).toBe(404)
      expect((await get('/incoming-invoices/123')).statusCode).toBe(400)
    })
  })

  describe('Get the XML (GET /incoming-invoices/:accessKey/xml)', () => {
    it('Returns the XML as stored', async () => {
      await orchestrator.createIncomingInvoice({ accessKey: key(5) })

      const response = await get(`/incoming-invoices/${key(5)}/xml`)

      expect(response.statusCode).toBe(200)
      expect(response.headers['content-type']).toContain('application/xml')
      expect(response.body).toMatch(/^<\?xml/)
      expect(response.body).toContain(`<chNFe>${key(5)}</chNFe>`)
    })

    it('Requires the API key', async () => {
      const response = await app!.inject({
        method: 'GET',
        url: `/incoming-invoices/${key(5)}/xml`
      })
      expect(response.statusCode).toBe(401)
    })
  })
})

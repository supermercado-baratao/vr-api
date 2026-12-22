import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { IncomingInvoiceRepository } from '@/modules/incoming-invoice/incoming-invoice.repository'
import {
  EntryIssue,
  EntryIssues,
  IncomingInvoiceDetail,
  InvoiceDirection,
  InvoicePurpose,
  ItemCheckStatus,
  ItemMatchType,
  ManifestationStatus,
  PendingInvoices,
  UnconfirmedInvoices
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
        manifestation: ManifestationStatus.Acknowledged,
        authorizedAt: '2026-12-20T08:00:00-03:00',
        manifestationDeadline: '2027-03-20',
        daysToDeadline: 88,
        firstDueDate: null,
        overdue: false,
        entry: null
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
        entry: {
          id: 1,
          entryDate: '2026-12-02',
          finalized: false,
          totalInCents: 124500
        }
      })
    })

    it('Returns 404 for an unknown key and 400 for a malformed one', async () => {
      expect((await get(`/incoming-invoices/${key(99)}`)).statusCode).toBe(404)
      expect((await get('/incoming-invoices/123')).statusCode).toBe(400)
    })
  })

  describe('Overdue installments in the pending list', () => {
    it('Tells the earliest due date and whether it has passed', async () => {
      await orchestrator.createIncomingInvoice({
        accessKey: key(1),
        number: 1,
        issuedAt: '2026-12-01T09:00:00-03:00',
        installments: [
          { number: '002', dueDate: '2027-01-15', amount: '622.50' },
          { number: '001', dueDate: '2026-12-15', amount: '622.50' }
        ]
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(2),
        number: 2,
        issuedAt: '2026-12-02T09:00:00-03:00',
        installments: [
          { number: '001', dueDate: '2026-12-22', amount: '1245.00' }
        ]
      })

      const pending = await getPending()

      expect(pending.summary.overdue).toBe(1)
      expect(
        pending.invoices.map(({ firstDueDate, overdue }) => [
          firstDueDate,
          overdue
        ])
      ).toEqual([
        ['2026-12-15', true],
        ['2026-12-22', false]
      ])
    })
  })

  describe('List the entered invoices awaiting the confirmation (GET /incoming-invoices/unconfirmed)', () => {
    it('Lists the entered ones without a conclusive manifestation and within the deadline, closest first', async () => {
      // Autorizada há 80 dias: faltam 10 para o prazo de 90
      await orchestrator.createIncomingInvoice({
        accessKey: key(1),
        number: 1,
        issuedAt: '2026-10-03T10:00:00-03:00'
      })
      await orchestrator.createInvoiceEntry(key(1))
      await orchestrator.createIncomingInvoice({
        accessKey: key(2),
        number: 2,
        issuedAt: '2026-12-10T10:00:00-03:00'
      })
      await orchestrator.createInvoiceEntry(key(2))
      // Prazo vencido: a operação já pode ser presumida confirmada
      await orchestrator.createIncomingInvoice({
        accessKey: key(3),
        issuedAt: '2026-09-20T10:00:00-03:00'
      })
      await orchestrator.createInvoiceEntry(key(3))
      // Confirmada, ou ainda sem lançamento: fora da lista
      await orchestrator.createIncomingInvoice({
        accessKey: key(4),
        manifestationId: 1
      })
      await orchestrator.createInvoiceEntry(key(4))
      await orchestrator.createIncomingInvoice({ accessKey: key(5) })

      const response = await get('/incoming-invoices/unconfirmed')

      expect(response.statusCode).toBe(200)
      const unconfirmed = response.json<UnconfirmedInvoices>()
      expect(unconfirmed).toMatchObject({
        today: TODAY,
        deadlineDays: 90,
        summary: { total: 2, urgent: 0, totalInCents: 2 * 124500 }
      })
      expect(
        unconfirmed.invoices.map(
          ({ number, manifestationDeadline, daysToDeadline }) => [
            number,
            manifestationDeadline,
            daysToDeadline
          ]
        )
      ).toEqual([
        [1, '2027-01-01', 10],
        [2, '2027-03-10', 78]
      ])
      expect(unconfirmed.invoices[0].entry).toMatchObject({ id: 1 })
    })
  })

  describe('List the entry issues (GET /incoming-invoices/entry-issues)', () => {
    it('Points out the entries not finalized or with another total', async () => {
      await orchestrator.createIncomingInvoice({ accessKey: key(1), number: 1 })
      await orchestrator.createInvoiceEntry(key(1), { finalized: false })
      await orchestrator.createIncomingInvoice({ accessKey: key(2), number: 2 })
      await orchestrator.createInvoiceEntry(key(2), { total: '1200.00' })
      await orchestrator.createIncomingInvoice({ accessKey: key(3), number: 3 })
      await orchestrator.createInvoiceEntry(key(3))

      const response = await get('/incoming-invoices/entry-issues')

      expect(response.statusCode).toBe(200)
      const { invoices } = response.json<EntryIssues>()
      expect(invoices.map(({ number, issues }) => [number, issues])).toEqual([
        [1, [EntryIssue.NotFinalized]],
        [2, [EntryIssue.TotalMismatch]]
      ])
      expect(invoices[1].entry).toMatchObject({ totalInCents: 120000 })
    })
  })

  describe('Check the items against the VR catalog (GET /incoming-invoices/:accessKey)', () => {
    it('Finds the product by the supplier code first, then by the GTIN', async () => {
      await orchestrator.createProduct({
        id: 10,
        description: 'LEITE EXEMPLO 1L',
        store: { price: '5.9900', cost: '4.2500' }
      })
      await orchestrator.createProduct({
        id: 11,
        description: 'CAFE EXEMPLO 250G',
        codes: [
          { code: '7890000000024' },
          { code: '17890000000021', quantity: 10 }
        ],
        store: { price: '12.9900', cost: '6.0000' }
      })
      await orchestrator.createProduct({
        id: 12,
        description: 'SABAO EXEMPLO',
        store: { price: '3.0000', cost: '0' }
      })
      await orchestrator.createIncomingInvoice({
        accessKey: key(1),
        items: [
          {
            description: 'LEITE 12X1L',
            code: 'L12',
            quantity: '2',
            unitPrice: '51.00'
          },
          {
            description: 'CAFE 10X250G',
            code: 'C10',
            ean: '17890000000021',
            taxableEan: '7890000000024',
            quantity: '1',
            unitPrice: '90.00'
          },
          {
            description: 'SABAO',
            code: 'S1',
            quantity: '1',
            unitPrice: '2.00'
          },
          {
            description: 'NOVIDADE',
            code: 'N1',
            quantity: '1',
            unitPrice: '9.00'
          }
        ]
      })
      await orchestrator.createSupplierProduct({
        productId: 10,
        code: 'OUTRO',
        packageQuantity: 1,
        extraCode: { code: 'L12', packageQuantity: 12 }
      })
      await orchestrator.createSupplierProduct({ productId: 12, code: 'S1' })

      const detail = (
        await get(`/incoming-invoices/${key(1)}`)
      ).json<IncomingInvoiceDetail>()

      expect(detail.itemChecks).toEqual([
        {
          status: ItemCheckStatus.Ok,
          product: {
            id: 10,
            description: 'LEITE EXEMPLO 1L',
            matchedBy: ItemMatchType.SupplierCode,
            packageQuantity: 12,
            costInCents: 425
          },
          invoiceUnitCostInCents: 425,
          costVariationPercent: 0
        },
        {
          // 90,00 por 10 unidades = 9,00, 50% acima do custo de 6,00
          status: ItemCheckStatus.CostDiverges,
          product: {
            id: 11,
            description: 'CAFE EXEMPLO 250G',
            matchedBy: ItemMatchType.Barcode,
            packageQuantity: 10,
            costInCents: 600
          },
          invoiceUnitCostInCents: 900,
          costVariationPercent: 50
        },
        {
          status: ItemCheckStatus.NoCost,
          product: {
            id: 12,
            description: 'SABAO EXEMPLO',
            matchedBy: ItemMatchType.SupplierCode,
            packageQuantity: 1,
            costInCents: null
          },
          invoiceUnitCostInCents: 200,
          costVariationPercent: null
        },
        {
          status: ItemCheckStatus.NotRegistered,
          product: null,
          invoiceUnitCostInCents: null,
          costVariationPercent: null
        }
      ])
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

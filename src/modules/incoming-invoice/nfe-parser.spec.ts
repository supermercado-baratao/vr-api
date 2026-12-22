import {
  InvoiceDirection,
  InvoicePurpose
} from '@/modules/incoming-invoice/incoming-invoice.types'
import {
  InvalidNfeXmlError,
  parseNfeXml
} from '@/modules/incoming-invoice/nfe-parser'
import {
  buildNfeXml,
  FIXTURE_ACCESS_KEY
} from '@/modules/incoming-invoice/nfe-xml.fixture'

describe('parseNfeXml', () => {
  it('Reads the header, the parties and the authorization', () => {
    const document = parseNfeXml(buildNfeXml())

    expect(document).toMatchObject({
      accessKey: FIXTURE_ACCESS_KEY,
      model: '55',
      series: '1',
      number: 1234,
      issuedAt: '2026-12-01T09:35:37-03:00',
      operation: 'VENDA DE MERCADORIA',
      direction: InvoiceDirection.Exit,
      purpose: InvoicePurpose.Normal,
      production: true,
      issuer: {
        document: '11222333000181',
        name: 'DISTRIBUIDORA EXEMPLO LTDA',
        tradeName: 'EXEMPLO',
        stateRegistration: '012345678',
        address: { city: 'CIDADE EXEMPLO', state: 'BA', zipCode: '04500000' }
      },
      recipient: { document: '99888777000166', name: 'MERCADO DE TESTE LTDA' },
      authorization: {
        protocol: '129260000000001',
        statusCode: '100',
        reason: 'Autorizado o uso da NF-e'
      },
      additionalInfo: { taxpayer: 'Pedido 42', fiscal: 'ICMS RECOLHIDO' }
    })
  })

  it('Keeps codes as text and the values in cents', () => {
    const [item] = parseNfeXml(buildNfeXml()).items

    expect(item).toEqual({
      number: 1,
      code: 'P1',
      ean: '7890000000017',
      taxableEan: null,
      description: 'ACUCAR CRISTAL EXEMPLO 10X1KG',
      ncm: '17011400',
      cest: null,
      cfop: '5102',
      unit: 'FD',
      quantity: 30,
      unitPrice: 41.5,
      totalInCents: 124500,
      discountInCents: 0,
      freightInCents: 0,
      insuranceInCents: 0,
      otherInCents: 0,
      taxCode: '000',
      icmsBaseInCents: 124500,
      icmsRate: 20.5,
      icmsInCents: 25523,
      icmsStBaseInCents: 0,
      icmsStInCents: 0,
      ipiRate: 0,
      ipiInCents: 0,
      additionalInfo: 'Lote 140077'
    })
  })

  it('Reads every item, the totals, the transport and the billing', () => {
    const document = parseNfeXml(
      buildNfeXml({
        items: [
          { description: 'ITEM A', quantity: '2', unitPrice: '10.00' },
          {
            description: 'ITEM B',
            ean: '7890000000024',
            quantity: '1',
            unitPrice: '5.55'
          }
        ],
        installments: [
          { number: '001', dueDate: '2027-01-15', amount: '12.00' },
          { number: '002', dueDate: '2027-02-15', amount: '13.55' }
        ]
      })
    )

    expect(
      document.items.map((item) => [item.number, item.ean, item.totalInCents])
    ).toEqual([
      [1, null, 2000],
      [2, '7890000000024', 555]
    ])
    expect(document.totals).toMatchObject({
      productsInCents: 2555,
      totalInCents: 2555,
      approximateTaxesInCents: 1234
    })
    expect(document.transport).toEqual({
      freightMode: '0',
      carrier: {
        document: '11222333000181',
        name: 'DISTRIBUIDORA EXEMPLO LTDA',
        stateRegistration: '012345678',
        address: 'RUA DAS FLORES, 100',
        city: 'CIDADE EXEMPLO',
        state: 'BA'
      },
      vehicle: { plate: 'ABC1D23', state: 'BA', rntc: null },
      volumes: [
        {
          quantity: 10,
          species: 'CAIXA',
          brand: null,
          numbering: null,
          netWeight: 300,
          grossWeight: 301.5
        }
      ]
    })
    expect(document.billing).toEqual({
      invoice: {
        number: '1234',
        originalInCents: 2555,
        discountInCents: 0,
        netInCents: 2555
      },
      installments: [
        { number: '001', dueDate: '2027-01-15', amountInCents: 1200 },
        { number: '002', dueDate: '2027-02-15', amountInCents: 1355 }
      ]
    })
    expect(document.payments).toEqual([{ method: '15', amountInCents: 2555 }])
  })

  it('Reads a return issued by the supplier as an entry, with the referenced invoice', () => {
    const document = parseNfeXml(buildNfeXml({ tpNF: '0', finNFe: '4' }))

    expect(document.direction).toBe(InvoiceDirection.Entry)
    expect(document.purpose).toBe(InvoicePurpose.Return)
    expect(document.referencedKeys).toEqual([
      '29261111222333000181550010000011111000011111'
    ])
  })

  it('Reads an NF-e without the authorization (`NFe` root)', () => {
    const xml = buildNfeXml()
    const withoutProtocol = xml.slice(
      xml.indexOf('<NFe '),
      xml.indexOf('<protNFe')
    )

    const document = parseNfeXml(withoutProtocol)

    expect(document.accessKey).toBe(FIXTURE_ACCESS_KEY)
    expect(document.authorization).toBeNull()
  })

  it('Rejects what is not an NF-e', () => {
    expect(() => parseNfeXml('<resNFe><chNFe>1</chNFe></resNFe>')).toThrow(
      InvalidNfeXmlError
    )
    expect(() => parseNfeXml('not xml <')).toThrow(InvalidNfeXmlError)
  })
})

import { XMLParser } from 'fast-xml-parser'

import {
  Address,
  INVOICE_DIRECTION_BY_CODE,
  INVOICE_PURPOSE_BY_CODE,
  InvoiceDirection,
  InvoiceDocument,
  InvoiceItem,
  InvoiceParty,
  InvoicePurpose,
  InvoiceTransport
} from '@/modules/incoming-invoice/incoming-invoice.types'

/** Nó do XML como o `fast-xml-parser` devolve, com os valores como texto */
type XmlNode = { [key: string]: XmlValue }
type XmlValue = string | XmlNode | XmlValue[] | undefined

/** Elementos que podem se repetir: sempre lidos como lista */
const ARRAY_ELEMENTS = new Set([
  'det',
  'NFref',
  'vol',
  'dup',
  'detPag',
  'autXML',
  'obsCont',
  'obsFisco',
  'reboque'
])

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  // Tudo como texto: CST `00`, GTIN de 14 dígitos e CEP com zero à esquerda
  // não podem virar número
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  isArray: (name) => ARRAY_ELEMENTS.has(name)
})

export class InvalidNfeXmlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidNfeXmlError'
  }
}

const isNode = (value: XmlValue): value is XmlNode =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const node = (value: XmlValue): XmlNode | null => (isNode(value) ? value : null)

const list = (value: XmlValue): XmlNode[] =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value]).filter(
    isNode
  )

/** Texto do elemento, sem espaços nas pontas; `null` quando vazio */
const text = (value: XmlValue): string | null => {
  if (typeof value === 'string') return value.trim() || null
  if (isNode(value) && typeof value['#text'] === 'string') {
    return value['#text'].trim() || null
  }
  return null
}

const number = (value: XmlValue): number | null => {
  const raw = text(value)
  if (raw === null) return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

/** Valor decimal do XML (`1245.00`) em centavos; ausente vale 0 */
const cents = (value: XmlValue): number =>
  Math.round((number(value) ?? 0) * 100)

const toAddress = (address: XmlNode | null): Address | null =>
  address && {
    street: text(address.xLgr),
    number: text(address.nro),
    complement: text(address.xCpl),
    district: text(address.xBairro),
    city: text(address.xMun),
    cityCode: text(address.cMun),
    state: text(address.UF),
    zipCode: text(address.CEP),
    phone: text(address.fone)
  }

const toParty = (party: XmlNode, addressTag: string): InvoiceParty => ({
  document: text(party.CNPJ) ?? text(party.CPF),
  name: text(party.xNome) ?? '',
  tradeName: text(party.xFant),
  stateRegistration: text(party.IE),
  stateRegistrationSt: text(party.IEST),
  address: toAddress(node(party[addressTag])),
  email: text(party.email)
})

/** O grupo de imposto tem um único filho com o nome da tributação (ICMS00, ICMSSN102, IPITrib, ...) */
const onlyChild = (group: XmlNode | null): XmlNode | null => {
  if (!group) return null
  const child = Object.entries(group).find(
    ([key, value]) => !key.startsWith('@') && isNode(value)
  )
  return child ? (child[1] as XmlNode) : null
}

const toItem = (det: XmlNode): InvoiceItem => {
  const product = node(det.prod) ?? {}
  const taxes = node(det.imposto) ?? {}
  const icms = onlyChild(node(taxes.ICMS)) ?? {}
  const ipi = onlyChild(node(taxes.IPI)) ?? {}
  const gtin = (value: XmlValue) => {
    const raw = text(value)
    return raw && /^\d+$/.test(raw) ? raw : null
  }
  const origin = text(icms.orig)
  const situation = text(icms.CST) ?? text(icms.CSOSN)

  return {
    number: number(det['@nItem']) ?? 0,
    code: text(product.cProd) ?? '',
    ean: gtin(product.cEAN),
    taxableEan: gtin(product.cEANTrib),
    description: text(product.xProd) ?? '',
    ncm: text(product.NCM),
    cest: text(product.CEST),
    cfop: text(product.CFOP) ?? '',
    unit: text(product.uCom) ?? '',
    quantity: number(product.qCom) ?? 0,
    unitPrice: number(product.vUnCom) ?? 0,
    totalInCents: cents(product.vProd),
    discountInCents: cents(product.vDesc),
    freightInCents: cents(product.vFrete),
    insuranceInCents: cents(product.vSeg),
    otherInCents: cents(product.vOutro),
    taxCode: situation === null ? null : `${origin ?? ''}${situation}`,
    icmsBaseInCents: cents(icms.vBC),
    icmsRate: number(icms.pICMS) ?? 0,
    icmsInCents: cents(icms.vICMS),
    icmsStBaseInCents: cents(icms.vBCST),
    icmsStInCents: cents(icms.vICMSST),
    ipiRate: number(ipi.pIPI) ?? 0,
    ipiInCents: cents(ipi.vIPI),
    additionalInfo: text(det.infAdProd)
  }
}

const toTransport = (transp: XmlNode): InvoiceTransport => {
  const carrier = node(transp.transporta)
  const vehicle = node(transp.veicTransp)
  const plate = vehicle && text(vehicle.placa)
  return {
    freightMode: text(transp.modFrete) ?? '9',
    carrier: carrier && {
      document: text(carrier.CNPJ) ?? text(carrier.CPF),
      name: text(carrier.xNome),
      stateRegistration: text(carrier.IE),
      address: text(carrier.xEnder),
      city: text(carrier.xMun),
      state: text(carrier.UF)
    },
    vehicle: plate
      ? { plate, state: text(vehicle.UF), rntc: text(vehicle.RNTC) }
      : null,
    volumes: list(transp.vol).map((volume) => ({
      quantity: number(volume.qVol),
      species: text(volume.esp),
      brand: text(volume.marca),
      numbering: text(volume.nVol),
      netWeight: number(volume.pesoL),
      grossWeight: number(volume.pesoB)
    }))
  }
}

/** `dVenc` vem como `YYYY-MM-DD`; ignora qualquer outro formato */
const toDate = (value: XmlValue): string | null => {
  const raw = text(value)
  return raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null
}

/**
 * Lê o XML de uma NF-e (modelo 55), autorizada (`nfeProc`) ou não (`NFe`),
 * para o formato da API. Não confere a assinatura: o XML vem da SEFAZ pelo VR
 * Gerenciador XML. Lança `InvalidNfeXmlError` se não for uma NF-e.
 */
export const parseNfeXml = (xml: string): InvoiceDocument => {
  let root: XmlNode
  try {
    root = parser.parse(xml) as XmlNode
  } catch (error) {
    throw new InvalidNfeXmlError(
      `Malformed XML: ${error instanceof Error ? error.message : String(error)}`
    )
  }

  const proc = node(root.nfeProc)
  const nfe = node(proc ? proc.NFe : root.NFe)
  const inf = nfe && node(nfe.infNFe)
  const ide = inf && node(inf.ide)
  const emit = inf && node(inf.emit)
  if (!inf || !ide || !emit) {
    throw new InvalidNfeXmlError('The XML is not an NF-e (missing infNFe)')
  }

  const id = text(inf['@Id']) ?? ''
  const accessKey = id.replace(/^NFe/, '')
  if (!/^\d{44}$/.test(accessKey)) {
    throw new InvalidNfeXmlError(`Invalid access key in infNFe Id: ${id}`)
  }

  const dest = node(inf.dest)
  const total = node(node(inf.total)?.ICMSTot) ?? {}
  const cobr = node(inf.cobr)
  const fat = cobr && node(cobr.fat)
  const prot = proc && node(node(proc.protNFe)?.infProt)
  const infAdic = node(inf.infAdic)

  return {
    accessKey,
    model: text(ide.mod) ?? '55',
    series: text(ide.serie) ?? '',
    number: number(ide.nNF) ?? 0,
    // v2.00 tinha só a data em `dEmi`
    issuedAt: text(ide.dhEmi) ?? text(ide.dEmi) ?? '',
    departureAt: text(ide.dhSaiEnt),
    operation: text(ide.natOp) ?? '',
    direction:
      INVOICE_DIRECTION_BY_CODE[text(ide.tpNF) ?? '1'] ?? InvoiceDirection.Exit,
    purpose:
      INVOICE_PURPOSE_BY_CODE[text(ide.finNFe) ?? '1'] ?? InvoicePurpose.Normal,
    production: text(ide.tpAmb) !== '2',
    issuer: toParty(emit, 'enderEmit'),
    recipient: dest && toParty(dest, 'enderDest'),
    items: list(inf.det).map(toItem),
    totals: {
      icmsBaseInCents: cents(total.vBC),
      icmsInCents: cents(total.vICMS),
      icmsStBaseInCents: cents(total.vBCST),
      icmsStInCents: cents(total.vST),
      fcpInCents: cents(total.vFCP),
      fcpStInCents: cents(total.vFCPST),
      productsInCents: cents(total.vProd),
      freightInCents: cents(total.vFrete),
      insuranceInCents: cents(total.vSeg),
      discountInCents: cents(total.vDesc),
      otherInCents: cents(total.vOutro),
      ipiInCents: cents(total.vIPI),
      pisInCents: cents(total.vPIS),
      cofinsInCents: cents(total.vCOFINS),
      approximateTaxesInCents: cents(total.vTotTrib),
      totalInCents: cents(total.vNF)
    },
    transport: toTransport(node(inf.transp) ?? {}),
    billing: {
      invoice: fat && {
        number: text(fat.nFat),
        originalInCents: cents(fat.vOrig),
        discountInCents: cents(fat.vDesc),
        netInCents: cents(fat.vLiq)
      },
      installments: list(cobr?.dup).map((dup) => ({
        number: text(dup.nDup),
        dueDate: toDate(dup.dVenc),
        amountInCents: cents(dup.vDup)
      }))
    },
    payments: list(node(inf.pag)?.detPag).map((payment) => ({
      method: text(payment.tPag) ?? '',
      amountInCents: cents(payment.vPag)
    })),
    authorization: prot && {
      protocol: text(prot.nProt),
      authorizedAt: text(prot.dhRecbto),
      statusCode: text(prot.cStat),
      reason: text(prot.xMotivo)
    },
    referencedKeys: list(ide.NFref)
      .map((ref) => text(ref.refNFe))
      .filter((key): key is string => key !== null),
    additionalInfo: {
      taxpayer: infAdic && text(infAdic.infCpl),
      fiscal: infAdic && text(infAdic.infAdFisco)
    }
  }
}

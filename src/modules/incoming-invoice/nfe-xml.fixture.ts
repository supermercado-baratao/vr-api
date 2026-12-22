/**
 * XML de NF-e fictícia, no formato que o VR Gerenciador XML guarda
 * (`nfeProc`), para os testes. Fornecedor, loja e produtos são inventados.
 */
export type NfeXmlFixture = {
  accessKey?: string
  number?: number
  /** `dhEmi` */
  issuedAt?: string
  /** `dhRecbto` do protocolo; padrão: `issuedAt` */
  authorizedAt?: string
  operation?: string
  tpNF?: '0' | '1'
  finNFe?: '1' | '2' | '3' | '4'
  issuerCnpj?: string
  /** Itens em `vProd`; o total da nota é a soma */
  items?: {
    description: string
    /** `cProd`; padrão `P1`, `P2`, ... */
    code?: string
    ean?: string
    taxableEan?: string
    quantity: string
    unitPrice: string
  }[]
  /** Monta as duplicatas de `cobr` */
  installments?: { number: string; dueDate: string; amount: string }[]
}

export const FIXTURE_ACCESS_KEY = '29261211222333000181550010000012341000012345'

const toDecimal = (cents: number) => (cents / 100).toFixed(2)

export const buildNfeXml = ({
  accessKey = FIXTURE_ACCESS_KEY,
  number = 1234,
  issuedAt = '2026-12-01T09:35:37-03:00',
  authorizedAt,
  operation = 'VENDA DE MERCADORIA',
  tpNF = '1',
  finNFe = '1',
  issuerCnpj = '11222333000181',
  items = [
    {
      description: 'ACUCAR CRISTAL EXEMPLO 10X1KG',
      ean: '7890000000017',
      quantity: '30.0000',
      unitPrice: '41.5000000000'
    }
  ],
  installments = []
}: NfeXmlFixture = {}): string => {
  const totals = items.map((item) =>
    Math.round(Number(item.quantity) * Number(item.unitPrice) * 100)
  )
  const total = toDecimal(totals.reduce((sum, value) => sum + value, 0))
  const det = items
    .map(
      (item, index) =>
        `<det nItem="${index + 1}"><prod><cProd>${item.code ?? `P${index + 1}`}</cProd><cEAN>${item.ean ?? 'SEM GTIN'}</cEAN><xProd>${item.description}</xProd><NCM>17011400</NCM><CFOP>5102</CFOP><uCom>FD</uCom><qCom>${item.quantity}</qCom><vUnCom>${item.unitPrice}</vUnCom><vProd>${toDecimal(totals[index])}</vProd><cEANTrib>${item.taxableEan ?? 'SEM GTIN'}</cEANTrib><uTrib>FD</uTrib><qTrib>${item.quantity}</qTrib><vUnTrib>${item.unitPrice}</vUnTrib><indTot>1</indTot></prod><imposto><ICMS><ICMS00><orig>0</orig><CST>00</CST><modBC>3</modBC><vBC>${toDecimal(totals[index])}</vBC><pICMS>20.50</pICMS><vICMS>${toDecimal(Math.round(totals[index] * 0.205))}</vICMS></ICMS00></ICMS><IPI><cEnq>999</cEnq><IPINT><CST>53</CST></IPINT></IPI></imposto><infAdProd>Lote 140077</infAdProd></det>`
    )
    .join('')
  const cobr =
    installments.length === 0
      ? ''
      : `<cobr><fat><nFat>${number}</nFat><vOrig>${total}</vOrig><vDesc>0.00</vDesc><vLiq>${total}</vLiq></fat>${installments
          .map(
            (dup) =>
              `<dup><nDup>${dup.number}</nDup><dVenc>${dup.dueDate}</dVenc><vDup>${dup.amount}</vDup></dup>`
          )
          .join('')}</cobr>`

  return `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${accessKey}" versao="4.00"><ide><cUF>29</cUF><cNF>00001234</cNF><natOp>${operation}</natOp><mod>55</mod><serie>1</serie><nNF>${number}</nNF><dhEmi>${issuedAt}</dhEmi><dhSaiEnt>${issuedAt}</dhSaiEnt><tpNF>${tpNF}</tpNF><idDest>1</idDest><cMunFG>2900000</cMunFG><tpImp>1</tpImp><tpEmis>1</tpEmis><cDV>5</cDV><tpAmb>1</tpAmb><finNFe>${finNFe}</finNFe><indFinal>0</indFinal><indPres>9</indPres><procEmi>0</procEmi><verProc>1.0</verProc>${finNFe === '4' ? '<NFref><refNFe>29261111222333000181550010000011111000011111</refNFe></NFref>' : ''}</ide><emit><CNPJ>${issuerCnpj}</CNPJ><xNome>DISTRIBUIDORA EXEMPLO LTDA</xNome><xFant>EXEMPLO</xFant><enderEmit><xLgr>RUA DAS FLORES</xLgr><nro>100</nro><xBairro>CENTRO</xBairro><cMun>2900000</cMun><xMun>CIDADE EXEMPLO</xMun><UF>BA</UF><CEP>04500000</CEP><cPais>1058</cPais><xPais>BRASIL</xPais><fone>7730000000</fone></enderEmit><IE>012345678</IE><CRT>3</CRT></emit><dest><CNPJ>99888777000166</CNPJ><xNome>MERCADO DE TESTE LTDA</xNome><enderDest><xLgr>PRACA DO MERCADO</xLgr><nro>1</nro><xBairro>CENTRO</xBairro><cMun>2900001</cMun><xMun>OUTRA CIDADE</xMun><UF>BA</UF><CEP>45000000</CEP></enderDest><indIEDest>1</indIEDest><IE>987654321</IE></dest>${det}<total><ICMSTot><vBC>${total}</vBC><vICMS>0.00</vICMS><vICMSDeson>0</vICMSDeson><vFCP>0</vFCP><vBCST>0</vBCST><vST>0</vST><vFCPST>0</vFCPST><vFCPSTRet>0</vFCPSTRet><vProd>${total}</vProd><vFrete>0</vFrete><vSeg>0</vSeg><vDesc>0</vDesc><vII>0</vII><vIPI>0</vIPI><vIPIDevol>0</vIPIDevol><vPIS>0</vPIS><vCOFINS>0</vCOFINS><vOutro>0</vOutro><vNF>${total}</vNF><vTotTrib>12.34</vTotTrib></ICMSTot></total><transp><modFrete>0</modFrete><transporta><CNPJ>${issuerCnpj}</CNPJ><xNome>DISTRIBUIDORA EXEMPLO LTDA</xNome><IE>012345678</IE><xEnder>RUA DAS FLORES, 100</xEnder><xMun>CIDADE EXEMPLO</xMun><UF>BA</UF></transporta><veicTransp><placa>ABC1D23</placa><UF>BA</UF></veicTransp><vol><qVol>10</qVol><esp>CAIXA</esp><pesoL>300.000</pesoL><pesoB>301.500</pesoB></vol></transp>${cobr}<pag><detPag><tPag>15</tPag><vPag>${total}</vPag></detPag></pag><infAdic><infAdFisco>ICMS RECOLHIDO</infAdFisco><infCpl>Pedido 42</infCpl></infAdic></infNFe><Signature xmlns="http://www.w3.org/2000/09/xmldsig#"><SignedInfo/></Signature></NFe><protNFe versao="4.00"><infProt><tpAmb>1</tpAmb><verAplic>BA</verAplic><chNFe>${accessKey}</chNFe><dhRecbto>${authorizedAt ?? issuedAt}</dhRecbto><nProt>129260000000001</nProt><digVal>x</digVal><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></nfeProc>`
}

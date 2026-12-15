/** Um código de barras do produto (`produtoautomacao`), da menor para a maior embalagem */
export type ProductCode = {
  code: string
  /** Sigla do tipo de embalagem do código (`UN`, `CX`, `KG`, ...) */
  unit: string | null
  /** Unidades vendidas a cada leitura do código (ex.: 12 no EAN da caixa) */
  quantity: number
}

/**
 * Dados do produto na loja configurada (`produtocomplemento`), em centavos.
 * Os valores do VR têm 4 casas decimais e são arredondados para centavos.
 */
export type ProductStore = {
  /** Cadastro ativo na loja (`id_situacaocadastro = 1`) */
  active: boolean
  priceInCents: number | null
  /** Preço agendado para o dia seguinte; `null` quando não há agendamento */
  nextDayPriceInCents: number | null
  /** Custo com imposto; `0` costuma ser produto sem custo cadastrado */
  costInCents: number | null
}

export type Product = {
  /** `produto.id`, também usado como código interno */
  id: number
  description: string
  shortDescription: string | null
  /** Sigla do tipo de embalagem de venda (`UN`, `KG`, ...) */
  unit: string | null
  codes: ProductCode[]
  /** `null` quando o produto não tem cadastro na loja */
  store: ProductStore | null
}

export type ProductSearch = {
  /** Palavras que precisam aparecer na descrição, em qualquer ordem */
  search?: string
  limit: number
  cursor?: string
}

/** Como um código informado chegou ao produto */
export enum ProductMatchType {
  /** Código de barras em `produtoautomacao` (EAN, DUN ou código de balança) */
  Barcode = 'barcode',
  /** Nenhum código de barras: o código é o `produto.id` */
  Id = 'id'
}

export type ProductMatch = {
  matchedBy: ProductMatchType
  /** O código de barras que casou; `null` quando casou pelo id */
  matchedCode: ProductCode | null
  product: Product
}

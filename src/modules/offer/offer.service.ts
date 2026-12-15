import { Injectable } from '@nestjs/common'

import { OfferItem, OfferValidation } from '@/modules/offer/offer.types'
import {
  buildOfferValidation,
  getOneDigitVariants
} from '@/modules/offer/offer-validation'
import { ProductService } from '@/modules/product/product.service'

/**
 * Conferência de ofertas contra o VR. Não altera nada: a correção de preço é
 * feita no próprio VR.
 */
@Injectable()
export class OfferService {
  constructor(private readonly productService: ProductService) {}

  /**
   * Busca todos os códigos da oferta numa consulta e, para os não encontrados
   * com dígito verificador inválido, os códigos a um dígito de distância
   */
  async validate(items: OfferItem[]): Promise<OfferValidation> {
    const codes = [...new Set(items.flatMap((item) => item.codes))]
    const matches = await this.productService.findManyByCodes(codes)

    const variants = [
      ...new Set(
        codes
          .filter((code) => !matches.has(code))
          .flatMap((code) => getOneDigitVariants(code))
      )
    ]
    const variantMatches = await this.productService.findManyByCodes(variants)

    return buildOfferValidation(items, matches, variantMatches)
  }
}

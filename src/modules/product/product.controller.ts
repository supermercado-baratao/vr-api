import { Controller, Get, Param, Query } from '@nestjs/common'
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags
} from '@nestjs/swagger'

import {
  ApiAuthenticated,
  ApiCommonResponses
} from '@/common/decorators/api-docs.decorator'
import { ErrorResponseDto } from '@/common/dto'
import {
  ProductCodeRequestParamsDto,
  ProductMatchResponseDto,
  ProductPageResponseDto,
  SearchProductsQueryDto
} from '@/modules/product/dto'
import { ProductService } from '@/modules/product/product.service'

@ApiTags('products')
@ApiAuthenticated()
@ApiCommonResponses()
@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get()
  @ApiOperation({
    summary: 'Search products by description',
    description:
      'Cursor-paginated by product id. Send the `nextCursor` of a page as `cursor` to get the next one'
  })
  @ApiOkResponse({
    description: 'The page of products has been successfully retrieved',
    type: ProductPageResponseDto
  })
  async findPage(
    @Query() query: SearchProductsQueryDto
  ): Promise<ProductPageResponseDto> {
    const page = await this.productService.findPage(query)
    return new ProductPageResponseDto(page)
  }

  @Get('codes/:code')
  @ApiOperation({
    summary: 'Get a product by barcode or internal code',
    description:
      'Looks the code up as a barcode first and, when no barcode matches, as the product id'
  })
  @ApiNotFoundResponse({
    description: 'No product has this code',
    type: ErrorResponseDto
  })
  @ApiOkResponse({
    description: 'The product has been successfully retrieved',
    type: ProductMatchResponseDto
  })
  async getByCode(
    @Param() params: ProductCodeRequestParamsDto
  ): Promise<ProductMatchResponseDto> {
    const match = await this.productService.getByCode(params.code)
    return new ProductMatchResponseDto(match)
  }
}

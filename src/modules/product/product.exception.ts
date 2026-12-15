import { NotFoundException } from '@nestjs/common'

export class ProductNotFoundException extends NotFoundException {
  constructor(message: string = 'Product not found') {
    super(message)
    this.name = 'ProductNotFoundException'
  }
}

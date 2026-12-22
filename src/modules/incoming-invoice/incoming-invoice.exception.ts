import { NotFoundException } from '@nestjs/common'

export class IncomingInvoiceNotFoundException extends NotFoundException {
  constructor(message: string = 'Incoming invoice not found') {
    super(message)
    this.name = 'IncomingInvoiceNotFoundException'
  }
}

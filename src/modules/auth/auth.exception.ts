import { UnauthorizedException } from '@nestjs/common'

export class UnauthenticatedException extends UnauthorizedException {
  constructor(message: string = 'Unauthorized') {
    super(message)
    this.name = 'UnauthenticatedException'
  }
}

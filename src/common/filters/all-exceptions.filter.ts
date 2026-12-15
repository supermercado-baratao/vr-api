import { ArgumentsHost, Catch, HttpException, HttpStatus } from '@nestjs/common'
import { BaseExceptionFilter, HttpAdapterHost } from '@nestjs/core'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

import { ErrorResponseDto } from '@/common/dto'

const INTERNAL_SERVER_ERROR: ErrorResponseDto = {
  statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
  message: 'Internal server error',
  error: 'Internal Server Error'
}

/**
 * `HttpException` (inclusive as exceções de domínio) mantém o formato padrão
 * do Nest. Qualquer outro erro é inesperado: é logado com stack e correlation
 * id, e o cliente recebe um `500` sem detalhes internos.
 */
@Catch()
export class AllExceptionsFilter extends BaseExceptionFilter {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    @InjectPinoLogger(AllExceptionsFilter.name)
    private readonly logger: PinoLogger
  ) {
    super()
  }

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (exception instanceof HttpException) {
      super.catch(exception, host)
      return
    }

    this.logger.error({ err: exception }, 'Unhandled exception')

    const { httpAdapter } = this.adapterHost
    httpAdapter.reply(
      host.switchToHttp().getResponse(),
      INTERNAL_SERVER_ERROR,
      INTERNAL_SERVER_ERROR.statusCode
    )
  }
}

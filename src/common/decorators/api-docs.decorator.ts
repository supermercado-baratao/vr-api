import { applyDecorators } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse
} from '@nestjs/swagger'

import { ErrorResponseDto } from '@/common/dto'

/** Respostas comuns a todas as rotas: validação e rate limit */
export const ApiCommonResponses = () =>
  applyDecorators(
    ApiBadRequestResponse({
      description: 'Invalid request body or params',
      type: ErrorResponseDto
    }),
    ApiTooManyRequestsResponse({
      description: 'Rate limit exceeded',
      type: ErrorResponseDto
    })
  )

/** Rotas que exigem `Authorization: Bearer <chave do app>` */
export const ApiAuthenticated = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiUnauthorizedResponse({
      description: 'Missing or invalid API key',
      type: ErrorResponseDto
    })
  )

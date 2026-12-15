import { createHash, timingSafeEqual } from 'node:crypto'

import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Reflector } from '@nestjs/core'
import { FastifyRequest } from 'fastify'
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino'

import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator'
import { AuthenticatedRequest } from '@/common/types/request'
import { parseApiKeys } from '@/config/api-keys'
import type { AppConfigService } from '@/config/env.validation'
import { UnauthenticatedException } from '@/modules/auth/auth.exception'

type StoredApiKey = { name: string; hash: Buffer }

const hash = (value: string) => createHash('sha256').update(value).digest()

/**
 * Exige `Authorization: Bearer <chave>` com uma das chaves de `API_KEYS`, exceto
 * nas rotas `@Public()`. As chaves são comparadas pelo hash em tempo constante,
 * e o nome do app autenticado vai para `request.client` e para os logs.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  private readonly apiKeys: StoredApiKey[]

  constructor(
    private readonly reflector: Reflector,
    @InjectPinoLogger(ApiKeyGuard.name) private readonly logger: PinoLogger,
    @Inject(ConfigService) config: AppConfigService
  ) {
    this.apiKeys = parseApiKeys(config.get('API_KEYS', { infer: true })).map(
      ({ name, key }) => ({ name, hash: hash(key) })
    )
  }

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ])
    if (isPublic) {
      return true
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const key = this.extractKeyFromHeader(request)
    const client = key ? this.findClient(key) : null
    if (!client) {
      throw new UnauthenticatedException()
    }

    request.client = client
    this.logger.assign({ client })
    return true
  }

  /** Percorre todas as chaves, sem parar na primeira, para não vazar qual casou pelo tempo */
  private findClient(key: string): string | null {
    const keyHash = hash(key)
    let client: string | null = null
    for (const { name, hash: storedHash } of this.apiKeys) {
      if (timingSafeEqual(keyHash, storedHash)) {
        client = name
      }
    }
    return client
  }

  private extractKeyFromHeader(request: FastifyRequest): string | null {
    const [type, key] = request.headers.authorization?.split(' ') ?? []
    return type === 'Bearer' && key ? key : null
  }
}

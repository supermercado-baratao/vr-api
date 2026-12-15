import { ConfigService } from '@nestjs/config'
import { plainToInstance } from 'class-transformer'
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  validateSync
} from 'class-validator'

import { API_KEYS_PATTERN } from '@/config/api-keys'

export enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test'
}

export enum LogLevel {
  Fatal = 'fatal',
  Error = 'error',
  Warn = 'warn',
  Info = 'info',
  Debug = 'debug',
  Trace = 'trace',
  Silent = 'silent'
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV: Environment = Environment.Development

  @IsInt()
  @Min(0)
  @Max(65535)
  PORT: number = 3000

  /**
   * Connection string do banco do VR. Use um role somente leitura: a API
   * também abre cada sessão com `default_transaction_read_only=on`
   */
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'VR_DATABASE_URL must be a valid PostgreSQL connection string'
  })
  VR_DATABASE_URL: string

  /** Conexões simultâneas com o VR: o banco é o mesmo dos PDVs da loja */
  @IsInt()
  @Min(1)
  @Max(10)
  VR_DATABASE_POOL_MAX: number = 2

  /** Tempo máximo de cada query no VR, em milissegundos */
  @IsInt()
  @Min(100)
  VR_STATEMENT_TIMEOUT: number = 15_000

  /** Loja (`loja.id`) cujos preços, custos e situação são consultados */
  @IsInt()
  @Min(1)
  VR_STORE_ID: number = 1

  /**
   * Chaves dos apps clientes no formato `nome:chave`, separadas por vírgula
   * (ex.: `sb-instagram:<chave>,cotacoes:<chave>`). Cada chave tem 32 ou mais
   * caracteres de `[A-Za-z0-9_-]`
   */
  @Matches(API_KEYS_PATTERN, {
    message:
      'API_KEYS must be a comma-separated list of name:key, with keys of 32+ characters'
  })
  API_KEYS: string

  /** Nível mínimo dos logs (pino); `.env.test` usa `silent` */
  @IsEnum(LogLevel)
  LOG_LEVEL: LogLevel = LogLevel.Info

  /** Origens permitidas no CORS, separadas por vírgula. Vazio desabilita o CORS. */
  @IsOptional()
  @IsString()
  CORS_ORIGIN?: string

  /** Janela do rate limit global, em milissegundos */
  @IsInt()
  @Min(1)
  THROTTLE_TTL: number = 60_000

  /** Quantidade de requisições permitidas por janela no rate limit global */
  @IsInt()
  @Min(1)
  THROTTLE_LIMIT: number = 100
}

/** `ConfigService` tipado com as variáveis validadas (`get` com `infer: true`) */
export type AppConfigService = ConfigService<EnvironmentVariables, true>

export const validateEnv = (config: Record<string, unknown>) => {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true
  })
  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false
  })
  if (errors.length > 0) {
    throw new Error(errors.toString())
  }
  return validatedConfig
}

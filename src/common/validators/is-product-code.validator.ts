import { buildMessage, ValidateBy, ValidationOptions } from 'class-validator'

/** Código de produto aceito nas consultas: até 14 dígitos (GTIN-14 / DUN-14) */
export const PRODUCT_CODE_PATTERN = /^\d{1,14}$/

export const IsProductCode = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isProductCode',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && PRODUCT_CODE_PATTERN.test(value),
        defaultMessage: buildMessage(
          (eachPrefix) =>
            `${eachPrefix}$property must have from 1 to 14 digits`,
          options
        )
      }
    },
    options
  )

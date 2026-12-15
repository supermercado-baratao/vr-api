/** Escapa `%`, `_` e `\` para usar um texto literal num padrão de `LIKE`/`ILIKE` */
export const escapeLike = (value: string): string =>
  value.replace(/[\\%_]/g, (char) => `\\${char}`)

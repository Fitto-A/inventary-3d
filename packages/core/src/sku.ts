// SKU = CÓDIGO-COLOR1-COLOR2..., en mayúsculas y sin acentos. Ej.: LIZ-NEG-ROJ.

const SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

export function normalizeCode(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function buildSku(productCode: string, colorCodes: string[] = []): string {
  return [productCode, ...colorCodes].map(normalizeCode).filter(Boolean).join('-');
}

export function isValidSku(sku: string): boolean {
  return SKU_PATTERN.test(sku);
}

/** Código de color sugerido: primeras 3 letras del nombre (Nafta Super → NAF). */
export function suggestColorCode(name: string): string {
  return normalizeCode(name).slice(0, 3);
}

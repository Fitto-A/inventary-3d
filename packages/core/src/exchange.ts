// Cotización oficial del dólar en pesos argentinos, para comparar con el "dólar de costeo".

export const OFFICIAL_USD_URL = 'https://dolarapi.com/v1/dolares/oficial';
export const RATE_ALERT_THRESHOLD = 0.05;

export async function fetchOfficialUsdRate(fetchFn: typeof fetch = fetch): Promise<number> {
  const response = await fetchFn(OFFICIAL_USD_URL);
  if (!response.ok) throw new Error('No se pudo consultar la cotización.');
  const { venta } = (await response.json()) as { venta?: unknown };
  if (typeof venta !== 'number' || !(venta > 0)) throw new Error('La cotización recibida no es válida.');
  return venta;
}

/** Cuánto cambió la cotización respecto del valor guardado (0,05 = 5 %). */
export function rateDifference(saved: number, official: number): number | null {
  return saved > 0 ? (official - saved) / saved : null;
}

export function needsRateAlert(saved: number, official: number): boolean {
  return Math.abs(rateDifference(saved, official) ?? 0) > RATE_ALERT_THRESHOLD;
}

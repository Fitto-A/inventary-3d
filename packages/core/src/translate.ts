// Traducción de títulos con MyMemory (gratis, sin clave). Si algo falla, queda el original.

const ENDPOINT = 'https://api.mymemory.translated.net/get';
const NAMED: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|quot|amp|lt|gt|apos);/gi, (match, code: string) => {
    if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? match;
    const point = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
}

interface Reply {
  responseStatus?: number | string;
  quotaFinished?: boolean | null;
  responseData?: { translatedText?: unknown };
}

export async function translateToSpanish(text: string, fetcher: typeof fetch = fetch): Promise<string> {
  // El servicio acepta hasta 500 bytes por consulta.
  if (!text.trim() || new TextEncoder().encode(text).length > 500) return text;
  try {
    const res = await fetcher(`${ENDPOINT}?${new URLSearchParams({ q: text, langpair: 'Autodetect|es' })}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return text;
    const body = (await res.json()) as Reply;
    const translated = body.responseData?.translatedText;
    // Un título ya en español responde 403; con el cupo agotado el aviso viene como traducción.
    if (Number(body.responseStatus) !== 200 || body.quotaFinished || typeof translated !== 'string') return text;
    if (translated.startsWith('MYMEMORY WARNING')) return text;
    return decodeEntities(translated).trim() || text;
  } catch {
    return text;
  }
}

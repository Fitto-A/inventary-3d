// Lógica de la función, sin APIs de Deno para poder testearla.

import {
  MakerWorldFormatError,
  MakerWorldNotSlicedError,
  normalizeDesign,
  parseMakerWorldUrl,
  type MakerWorldErrorCode,
} from '../../../packages/core/src/makerworld.ts';

export interface Deps {
  isUser(token: string): Promise<boolean>;
  fetch: typeof fetch;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const ERRORS: Record<MakerWorldErrorCode, [number, string]> = {
  unauthorized: [401, 'Iniciá sesión de nuevo.'],
  invalid_url: [400, 'Pegá un link de un diseño de makerworld.com.'],
  not_found: [404, 'No encontramos ese diseño en MakerWorld.'],
  unavailable: [502, 'MakerWorld no respondió. Podés cargar los datos a mano.'],
  bad_format: [502, 'MakerWorld cambió el formato de los datos. Cargalos a mano.'],
  not_sliced: [422, 'Este diseño no tiene perfiles laminados. Cargá los datos a mano.'],
};

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });

function fail(error: MakerWorldErrorCode) {
  const [status, message] = ERRORS[error];
  return reply({ error, message }, status);
}

export async function handleImport(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

  const token = /^Bearer (.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token || !(await deps.isUser(token))) return fail('unauthorized');

  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  const ref = typeof body?.url === 'string' ? parseMakerWorldUrl(body.url) : null;
  if (!ref) return fail('invalid_url');

  // La dirección se arma acá con el ID numérico: nunca se pide una URL recibida.
  let text: string;
  try {
    const res = await deps.fetch(`https://makerworld.com/api/v1/design-service/design/${ref.designId}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return fail('not_found');
    if (!res.ok) return fail('unavailable');
    text = await res.text();
  } catch {
    return fail('unavailable');
  }

  try {
    return reply(normalizeDesign(JSON.parse(text), ref));
  } catch (error) {
    if (error instanceof MakerWorldNotSlicedError) return fail('not_sliced');
    if (error instanceof SyntaxError || error instanceof MakerWorldFormatError) return fail('bad_format');
    throw error;
  }
}

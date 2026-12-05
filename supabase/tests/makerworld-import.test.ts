import { describe, expect, it, vi } from 'vitest';
import { handleImport } from '../functions/makerworld-import/handler.ts';

const link = 'https://makerworld.com/es/models/3500759-christmas-scalloped-tray-decorative-platter#profileId-4064581';
const raw = {
  title: 'Christmas Scalloped Tray',
  instances: [
    {
      id: 4064581,
      title: 'A1 Mini PLA',
      extention: {
        modelInfo: {
          compatibility: { devProductName: 'A1 mini' },
          plates: [{ prediction: 5235, weight: 42, filaments: [{ type: 'PLA', color: '#000000', usedG: '42' }] }],
        },
      },
    },
  ],
};

const request = (body: unknown = { url: link }, token: string | null = 'token-de-usuario') =>
  new Request('http://local/makerworld-import', {
    method: 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const deps = (respond: () => Response | Promise<Response> = () => Response.json(raw)) => ({
  isUser: async (token: string) => token === 'token-de-usuario',
  fetch: vi.fn(async () => respond()) as unknown as typeof fetch,
});

const call = async (req: Request, d = deps()) => {
  const res = await handleImport(req, d);
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, headers: res.headers, d };
};

describe('makerworld-import', () => {
  it.each([null, 'clave-anonima'])('rechaza sin usuario (%s)', async (token) => {
    const r = await call(request({ url: link }, token));
    expect([r.status, r.body.error, r.body.message]).toEqual([401, 'unauthorized', 'Iniciá sesión de nuevo.']);
    expect(r.d.fetch).not.toHaveBeenCalled();
  });

  it.each([{ url: 'https://evil.com/models/1' }, {}, 'no es json', null])('rechaza link inválido (%j)', async (body) => {
    const r = await call(request(body));
    expect([r.status, r.body.error]).toEqual([400, 'invalid_url']);
    expect(r.d.fetch).not.toHaveBeenCalled();
  });

  it('pide sólo la url armada y devuelve el diseño reducido', async () => {
    const r = await call(request());
    expect(vi.mocked(r.d.fetch).mock.calls.map((c) => c[0])).toEqual([
      'https://makerworld.com/api/v1/design-service/design/3500759',
    ]);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ designId: 3500759, selectedProfileId: 4064581 });
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('404 → not_found', async () => {
    const r = await call(request(), deps(() => Response.json({ code: 404 }, { status: 404 })));
    expect([r.status, r.body.error]).toEqual([404, 'not_found']);
  });

  it.each([
    ['403', () => new Response('<html>', { status: 403 })],
    ['500', () => new Response('', { status: 500 })],
    ['sin red o fuera de tiempo', () => Promise.reject(new Error('timeout'))],
  ])('%s → unavailable', async (_, respond) => {
    const r = await call(request(), deps(respond));
    expect([r.status, r.body.error]).toEqual([502, 'unavailable']);
  });

  it.each([
    ['HTML', () => new Response('<html></html>')],
    ['otra forma', () => Response.json({ hola: 1 })],
  ])('%s → bad_format', async (_, respond) => {
    const r = await call(request(), deps(respond));
    expect([r.status, r.body.error]).toEqual([502, 'bad_format']);
  });

  it('sin perfiles laminados → not_sliced', async () => {
    const design = { title: 'x', instances: [{ id: 1, extention: { modelInfo: { plates: [{ prediction: 0, weight: 0, filaments: [] }] } } }] };
    const r = await call(request(), deps(() => Response.json(design)));
    expect([r.status, r.body.error, r.body.message]).toEqual([422, 'not_sliced', 'Este diseño no tiene perfiles laminados. Cargá los datos a mano.']);
  });

  it('OPTIONS responde 204 con CORS', async () => {
    const res = await handleImport(new Request('http://local/x', { method: 'OPTIONS' }), deps());
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
  });
});

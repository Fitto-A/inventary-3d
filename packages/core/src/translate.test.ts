import { describe, expect, it, vi } from 'vitest';
import { translateToSpanish } from './translate';

const reply = (translatedText: string, extra: object = {}) =>
  Response.json({ responseStatus: 200, quotaFinished: false, responseData: { translatedText }, ...extra });
const fetcher = (res: () => Response) => vi.fn<typeof fetch>(async () => res());

describe('translateToSpanish', () => {
  it('devuelve la traducción y no manda correo', async () => {
    const f = fetcher(() => reply('Reno de punto - Navidad'));
    expect(await translateToSpanish('Knitted Reindeer - Christmas', f)).toBe('Reno de punto - Navidad');
    const url = String(f.mock.calls[0]![0]);
    expect(url).toContain('langpair=Autodetect%7Ces');
    expect(url).not.toContain('de=');
  });

  it('decodifica entidades HTML', async () => {
    const f = fetcher(() => reply('Drag&#243;n &quot;flexi&quot; &#39;x&#39; &amp; m&#225;s'));
    expect(await translateToSpanish('Dragon', f)).toBe('Dragón "flexi" \'x\' & más');
  });

  it.each([
    ['idioma ya español', () => reply('PLEASE SELECT TWO DISTINCT LANGUAGES', { responseStatus: '403' })],
    ['cupo agotado', () => reply('algo', { quotaFinished: true })],
    ['aviso como traducción', () => reply('MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS')],
    ['vacío', () => reply('')],
    ['HTTP 500', () => new Response('x', { status: 500 })],
    ['cuerpo no JSON', () => new Response('<html>')],
    [
      'sin red',
      () => {
        throw new TypeError('network');
      },
    ],
  ])('deja el original: %s', async (_, res) => {
    expect(await translateToSpanish('Dragon', fetcher(res))).toBe('Dragon');
  });

  it('no llama al servicio si no hay texto o pasa de 500 bytes', async () => {
    const f = fetcher(() => reply('x'));
    const long = 'ñ'.repeat(250) + 'a';
    expect(await translateToSpanish(long, f)).toBe(long);
    expect(await translateToSpanish('  ', f)).toBe('  ');
    expect(f).not.toHaveBeenCalled();
  });
});

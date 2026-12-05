// Lectura de diseños de makerworld.com. Es una API no documentada: todo lo que llega se
// valida antes de usarlo. Este archivo no importa nada porque también lo usa la Edge
// Function (Deno).

export interface MakerWorldRef {
  designId: number;
  instanceId: number | null;
}
export interface MakerWorldFilament {
  type: string;
  color: string;
  grams: number;
}
export interface MakerWorldPlate {
  minutes: number;
  grams: number;
  filaments: MakerWorldFilament[];
}
export interface MakerWorldVariant {
  printer: string;
  plates: MakerWorldPlate[];
}
export interface MakerWorldProfile {
  id: number;
  title: string;
  printer: string;
  plates: MakerWorldPlate[];
  variants: MakerWorldVariant[];
}
export interface MakerWorldDesign {
  designId: number;
  title: string;
  creator: string;
  license: string;
  coverUrl: string;
  selectedProfileId: number;
  profiles: MakerWorldProfile[];
}
export type MakerWorldErrorCode = 'invalid_url' | 'unauthorized' | 'not_found' | 'unavailable' | 'bad_format' | 'not_sliced';

export class MakerWorldFormatError extends Error {}
export class MakerWorldNotSlicedError extends Error {}

export function parseMakerWorldUrl(url: string): MakerWorldRef | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.hostname !== 'makerworld.com' && parsed.hostname !== 'www.makerworld.com') return null;
  const path = /^\/(?:[a-z]{2}(?:-[A-Za-z]{2,4})?\/)?models\/(\d{1,15})(?:-[^/]*)?\/?$/.exec(parsed.pathname);
  if (!path) return null;
  const profile = /^#profileId-(\d{1,15})$/.exec(parsed.hash);
  return { designId: Number(path[1]), instanceId: profile ? Number(profile[1]) : null };
}

export function makerWorldUrl(designId: number, profileId: number): string {
  return `https://makerworld.com/en/models/${designId}#profileId-${profileId}`;
}

type Json = Record<string, unknown>;
const object = (v: unknown): Json => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const amount = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

function readFilament(raw: unknown): MakerWorldFilament | null {
  const f = object(raw);
  const grams = amount(f.usedG);
  const type = text(f.type);
  return type && grams !== null ? { type, color: text(f.color), grams } : null;
}

/** Devuelve las placas sólo si todas se entienden: una suma parcial daría un costo falso. */
function readPlates(modelInfo: unknown): MakerWorldPlate[] | null {
  const plates = list(object(modelInfo).plates).map((raw) => {
    const p = object(raw);
    const seconds = amount(p.prediction);
    const grams = amount(p.weight);
    const filaments = list(p.filaments).map(readFilament);
    if (seconds === null || grams === null || filaments.some((f) => !f)) return null;
    return { minutes: seconds / 60, grams, filaments: filaments as MakerWorldFilament[] };
  });
  return plates.length && plates.every((p) => p) ? (plates as MakerWorldPlate[]) : null;
}

/** Sin laminar, MakerWorld informa tiempo o filamento en cero: no sirve para una receta. */
const isSliced = (plates: MakerWorldPlate[]) => plates.every((p) => p.minutes > 0 && p.filaments.some((f) => f.grams > 0));

function readProfile(raw: unknown): MakerWorldProfile | null {
  const instance = object(raw);
  const extension = object(instance.extention); // así está escrito en la respuesta
  const modelInfo = object(extension.modelInfo);
  const plates = readPlates(modelInfo);
  const id = amount(instance.id);
  if (!plates || id === null) return null;
  const variants = list(extension.otherCompatibilityModelInfo).flatMap((rawVariant) => {
    const v = object(rawVariant);
    const printer = text(v.devProductName);
    const variantPlates = readPlates(v.modelInfo);
    return printer && variantPlates && isSliced(variantPlates) ? [{ printer, plates: variantPlates }] : [];
  });
  return { id, title: text(instance.title) || `Perfil ${id}`, printer: text(object(modelInfo.compatibility).devProductName), plates, variants };
}

export function normalizeDesign(raw: unknown, ref: MakerWorldRef): MakerWorldDesign {
  const design = object(raw);
  const title = text(design.title);
  const readable = list(design.instances).flatMap((i) => readProfile(i) ?? []);
  if (!title || !readable.length) throw new MakerWorldFormatError('La respuesta de MakerWorld no tiene el formato esperado.');
  const profiles = readable.filter((p) => isSliced(p.plates));
  if (!profiles.length) throw new MakerWorldNotSlicedError('El diseño no tiene perfiles laminados.');
  const has = (id: unknown) => profiles.find((p) => p.id === id);
  const selected = has(ref.instanceId) ?? has(design.defaultInstanceId) ?? profiles[0]!;
  return {
    designId: ref.designId,
    title,
    creator: text(object(design.designCreator).name),
    license: text(design.license),
    coverUrl: text(design.coverUrl).startsWith('https://') ? text(design.coverUrl) : '',
    selectedProfileId: selected.id,
    profiles,
  };
}

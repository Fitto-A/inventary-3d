// Datos de un diseño de MakerWorld, pedidos a través de la Edge Function.

import { FunctionsHttpError } from '@supabase/supabase-js';
import type { MakerWorldDesign } from '@inv3d/core';
import { supabase } from './supabase';

const UNAVAILABLE = 'MakerWorld no respondió. Podés cargar los datos a mano.';

export async function fetchMakerWorldDesign(url: string): Promise<MakerWorldDesign> {
  const { data, error } = await supabase.functions.invoke<MakerWorldDesign>('makerworld-import', { body: { url } });
  if (!error && data) return data;
  let message = UNAVAILABLE;
  if (error instanceof FunctionsHttpError) {
    // Sólo los errores propios de la función traen un mensaje para mostrar.
    const body = (await (error.context as Response).json().catch(() => null)) as { error?: string; message?: string } | null;
    if (body?.error && body.message) message = body.message;
  }
  throw new Error(message);
}

// Trae los datos de un diseño de MakerWorld para el alta de productos. No guarda nada.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { handleImport } from './handler.ts';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);

Deno.serve((req) =>
  handleImport(req, {
    // La clave anónima sola no alcanza: el token tiene que ser de un usuario.
    isUser: async (token) => !!(await supabase.auth.getUser(token)).data.user,
    fetch,
  }),
);

import { createClient } from '@supabase/supabase-js';
import type { Client, Database } from '@inv3d/core';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: Client = isSupabaseConfigured
  ? createClient<Database>(url!, anonKey!)
  : (null as unknown as Client);

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PGlite, type Transaction } from '@electric-sql/pglite';

const migrationsDir = join(import.meta.dirname, '..', '..', 'migrations');

// Lo mínimo de Supabase que las migraciones necesitan: roles, auth.users,
// auth.uid() y los permisos por defecto sobre el esquema public.
const supabaseStub = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;

  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`;

/** Con `until` aplica sólo las migraciones anteriores a ese prefijo, para probar una migración sobre datos ya cargados. */
export async function createDb({ until }: { until?: string } = {}): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(supabaseStub);
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (until && file >= until) break;
    await applyMigration(db, file);
  }
  return db;
}

export async function applyMigration(db: PGlite, file: string): Promise<void> {
  try {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'));
  } catch (error) {
    throw new Error(`Falló la migración ${file}: ${(error as Error).message}`);
  }
}

export async function createUser(db: PGlite, email: string): Promise<string> {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  return id;
}

/** Ejecuta fn como un usuario autenticado, igual que una llamada desde la app. */
export async function asUser<T>(db: PGlite, userId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
    await tx.exec('set local role authenticated');
    return fn(tx);
  });
}

export async function one<T>(tx: Transaction | PGlite, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await tx.query<T>(sql, params);
  if (rows.length !== 1) throw new Error(`Se esperaba 1 fila y vinieron ${rows.length}: ${sql}`);
  return rows[0] as T;
}

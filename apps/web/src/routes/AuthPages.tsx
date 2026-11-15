import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import { createBusiness } from '@inv3d/core';
import { Button, Card, ErrorMessage, Input, ThemeToggle } from '../components/ui';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

/**
 * Pantallas de ingreso: a la izquierda (arriba en el celular) el nombre de la app
 * "se imprime" capa por capa; a la derecha, el formulario.
 */
function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="relative grid min-h-full lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <ThemeToggle className="absolute top-4 right-4 z-10 rounded-lg p-2 text-muted hover:bg-surface hover:text-ink" />

      <div className="relative flex flex-col border-b border-brand-200 lg:border-r lg:border-b-0">
        <section aria-label="Capas 3D" className="print-up layer-lines flex flex-1 flex-col justify-end bg-brand-50 px-6 pt-14 pb-6 sm:px-10 lg:px-14 lg:pb-12">
          <img src="/favicon.svg" alt="" className="mb-6 size-10 lg:size-12" />
          <p className="layer-text font-display text-[clamp(4rem,26vw,6.5rem)] leading-[0.82] font-extrabold tracking-[-0.04em] sm:text-[8rem] lg:text-[clamp(8rem,13vw,12rem)]">
            Capas
            <br />
            3D
          </p>
          <p className="mt-5 max-w-sm text-sm text-muted sm:text-base">Stock, producción, pedidos, ventas y costos de tu emprendimiento de impresión 3D.</p>
        </section>
        {/* Cabezal: queda fuera del recorte para verse mientras sube. */}
        <div className="print-head pointer-events-none absolute inset-x-0 h-0.5 bg-brand-500 shadow-[0_0_12px_2px] shadow-brand-500/60" aria-hidden />
      </div>

      <div className="flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <h1 className="font-display text-3xl leading-tight font-bold">{title}</h1>
            <p className="mt-1 text-sm text-muted">{subtitle}</p>
          </div>
          <Card className="p-6">{children}</Card>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const auth = useMutation({
    mutationFn: async () => {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error('Email o contraseña incorrectos');
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) setNotice('Te enviamos un email para confirmar la cuenta.');
      }
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    auth.mutate();
  };

  return (
    <AuthShell
      title={mode === 'signin' ? 'Ingresá a tu cuenta' : 'Creá tu cuenta'}
      subtitle={mode === 'signin' ? 'Con el email y la contraseña con que te registraste.' : 'Con tu email y una contraseña de al menos 8 caracteres.'}
    >
      <form onSubmit={submit} className="space-y-4">
        <Input label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input
          label="Contraseña"
          type="password"
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <ErrorMessage error={auth.error} />
        {notice && <p className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{notice}</p>}
        <Button type="submit" className="w-full" loading={auth.isPending}>
          {mode === 'signin' ? 'Ingresar' : 'Crear cuenta'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        {mode === 'signin' ? '¿No tenés cuenta?' : '¿Ya tenés cuenta?'}{' '}
        <button
          className="font-medium text-brand-600 hover:underline"
          onClick={() => {
            auth.reset();
            setMode(mode === 'signin' ? 'signup' : 'signin');
          }}
        >
          {mode === 'signin' ? 'Crear una' : 'Ingresar'}
        </button>
      </p>
    </AuthShell>
  );
}

export function OnboardingPage() {
  const { refreshBusinesses, selectBusiness, signOut } = useSession();
  const [name, setName] = useState('');

  const create = useMutation({
    mutationFn: () => createBusiness(supabase, name.trim()),
    onSuccess: async (id) => {
      selectBusiness(id);
      await refreshBusinesses();
    },
  });

  return (
    <AuthShell title="Creá tu negocio" subtitle="Vamos a cargar colores, ubicaciones y medios de pago por defecto. Después podés cambiarlos.">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        className="space-y-4"
      >
        <Input label="Nombre del emprendimiento" placeholder="Ej.: Figuras 3D" required value={name} onChange={(e) => setName(e.target.value)} />
        <ErrorMessage error={create.error} />
        <Button type="submit" className="w-full" disabled={!name.trim()} loading={create.isPending}>
          <Store className="size-4" />
          Crear negocio
        </Button>
      </form>
      <button onClick={signOut} className="mt-4 w-full text-center text-sm text-muted hover:text-ink">
        Cerrar sesión
      </button>
    </AuthShell>
  );
}

export function SetupNotice() {
  return (
    <AuthShell title="Falta configurar Supabase" subtitle="El panel necesita saber a qué base de datos conectarse.">
      <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
        <li>Creá un proyecto en supabase.com y aplicá las migraciones de la carpeta <code>supabase/migrations</code>.</li>
        <li>
          Copiá <code>apps/web/.env.example</code> como <code>apps/web/.env.local</code> y completá la URL y la clave pública (anon key).
        </li>
        <li>Reiniciá <code>npm run dev</code>.</li>
      </ol>
    </AuthShell>
  );
}

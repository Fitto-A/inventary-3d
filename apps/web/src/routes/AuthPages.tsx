import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Store } from 'lucide-react';
import { createBusiness } from '@inv3d/core';
import { Button, Card, ErrorMessage, Input } from '../components/ui';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto size-12" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
        </div>
        <Card className="p-6">{children}</Card>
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
    <AuthShell title="Inventario 3D" subtitle="Stock, producción, ventas y costos de tu emprendimiento">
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
        {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
        <Button type="submit" className="w-full" disabled={auth.isPending}>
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
        <Button type="submit" className="w-full" disabled={create.isPending || !name.trim()}>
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

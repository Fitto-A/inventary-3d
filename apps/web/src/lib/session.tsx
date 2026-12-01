import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listMemberships, type Business, type MemberRole } from '@inv3d/core';
import { supabase } from './supabase';

const STORAGE_KEY = 'inv3d.businessId';

interface SessionState {
  session: Session | null;
  loading: boolean;
  businesses: (Business & { role: MemberRole })[];
  business: (Business & { role: MemberRole }) | null;
  selectBusiness: (id: string) => void;
  refreshBusinesses: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

function readStoredBusiness(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(readStoredBusiness);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        // getSession sólo lee el token guardado en el navegador. Si el usuario se borró del
        // servidor (por ejemplo al limpiar la base) el token sigue pareciendo válido y
        // después falla al crear datos. Se lo verifica y, si ya no existe, se cierra la sesión.
        const { error } = await supabase.auth.getUser();
        if (error && 'status' in error && (error.status === 401 || error.status === 403 || error.status === 404)) {
          await supabase.auth.signOut({ scope: 'local' });
          setSession(null);
          setAuthLoading(false);
          return;
        }
      }
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const memberships = useQuery({
    queryKey: ['memberships', session?.user.id],
    queryFn: () => listMemberships(supabase),
    enabled: Boolean(session),
  });

  const value = useMemo<SessionState>(() => {
    const businesses = (memberships.data ?? []).map((m) => ({ ...m.businesses, role: m.role }));
    const business = businesses.find((b) => b.id === selectedId) ?? businesses[0] ?? null;
    return {
      session,
      loading: authLoading || (Boolean(session) && memberships.isPending),
      businesses,
      business,
      selectBusiness: (id) => {
        setSelectedId(id);
        try {
          localStorage.setItem(STORAGE_KEY, id);
        } catch {
          // Sin almacenamiento local se usa el primer negocio.
        }
      },
      refreshBusinesses: async () => {
        await memberships.refetch();
      },
      signOut: async () => {
        await supabase.auth.signOut();
        queryClient.clear();
      },
    };
  }, [session, authLoading, memberships, selectedId, queryClient]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession fuera de SessionProvider');
  return ctx;
}

/** Negocio actual; sólo usar dentro de rutas que ya exigen un negocio. */
export function useBusiness() {
  const { business } = useSession();
  if (!business) throw new Error('No hay negocio seleccionado');
  return business;
}

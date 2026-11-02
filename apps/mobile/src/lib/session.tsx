import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listMemberships, type Business, type MemberRole } from '@inv3d/core';
import { supabase } from './supabase';

const STORAGE_KEY = 'inv3d.businessId';

type CurrentBusiness = Business & { role: MemberRole };

interface SessionState {
  session: Session | null;
  loading: boolean;
  businesses: CurrentBusiness[];
  business: CurrentBusiness | null;
  selectBusiness: (id: string) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(setSelectedId).catch(() => undefined);
    supabase.auth.getSession().then(({ data }) => {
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
    return {
      session,
      loading: authLoading || (Boolean(session) && memberships.isPending),
      businesses,
      business: businesses.find((b) => b.id === selectedId) ?? businesses[0] ?? null,
      selectBusiness: (id) => {
        setSelectedId(id);
        AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
      },
      signOut: async () => {
        await supabase.auth.signOut();
        queryClient.clear();
      },
    };
  }, [session, authLoading, memberships.data, memberships.isPending, selectedId, queryClient]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession fuera de SessionProvider');
  return ctx;
}

/** Negocio actual; las pantallas con pestañas sólo se muestran si existe. */
export function useBusiness(): CurrentBusiness {
  const { business } = useSession();
  if (!business) throw new Error('No hay negocio seleccionado');
  return business;
}

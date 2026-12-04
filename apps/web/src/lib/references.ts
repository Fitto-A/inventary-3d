// Valores de referencia para costos: catálogo de impresoras, kWh por moneda y cotización.

import { useQuery } from '@tanstack/react-query';
import { fetchOfficialUsdRate } from '@inv3d/core';
import { useBusiness } from './session';
import { supabase } from './supabase';

/** Plantilla global de modelos (no pertenece a ningún negocio). */
export function usePrinterModels() {
  return useQuery({
    queryKey: ['printer_models'],
    queryFn: async () => {
      const { data, error } = await supabase.from('printer_models').select('*').order('brand').order('model');
      if (error) throw error;
      return data;
    },
    staleTime: Infinity,
  });
}

/** Referencias de la moneda del negocio, o null si no hay. */
export function useCostReference() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['cost_references', business.currency],
    queryFn: async () => {
      const { data, error } = await supabase.from('cost_references').select('*').eq('currency', business.currency).maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: Infinity,
  });
}

/** Cotización oficial del día; sólo para negocios en pesos argentinos. Si falla, no hay dato. */
export function useOfficialUsdRate() {
  const business = useBusiness();
  return useQuery({
    // La moneda va en la clave para que un negocio en otra moneda no herede el dato en caché.
    queryKey: ['official_usd_rate', business.currency],
    queryFn: () => fetchOfficialUsdRate(),
    enabled: business.currency === 'ARS',
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

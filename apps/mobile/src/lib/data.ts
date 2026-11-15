import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { listVariantStock, type ColorOption, type ProductOption } from '@inv3d/core';
import { useBusiness } from './session';
import { supabase } from './supabase';

export function useVariantStock() {
  const business = useBusiness();
  return useQuery({ queryKey: ['variant_stock', business.id], queryFn: () => listVariantStock(supabase, business.id) });
}

export function useProducts() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['products', business.id],
    queryFn: async (): Promise<ProductOption[]> => {
      const { data, error } = await supabase
        .from('products')
        .select('id, code, name, list_price, color_slots, color_slot_labels, active')
        .eq('business_id', business.id)
        .eq('active', true)
        .order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function useColors() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['colors', business.id],
    queryFn: async (): Promise<ColorOption[]> => {
      const { data, error } = await supabase
        .from('colors')
        .select('id, name, code, hex, active')
        .eq('business_id', business.id)
        .eq('active', true)
        .order('name');
      if (error) throw error;
      return data;
    },
  });
}

export function usePaymentMethods() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['payment_methods', business.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payment_methods')
        .select('id, name')
        .eq('business_id', business.id)
        .eq('active', true)
        .order('sort_order');
      if (error) throw error;
      return data;
    },
  });
}

/** Mutación que refresca todos los datos al terminar bien. */
export function useSaveMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>, onSuccess?: (r: TResult) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      onSuccess?.(result);
    },
  });
}

/** Busca un cliente por nombre (sin distinguir mayúsculas) o lo crea. */
export async function findOrCreateCustomer(businessId: string, name: string): Promise<string | undefined> {
  const clean = name.trim();
  if (!clean) return undefined;
  const { data, error } = await supabase.from('customers').select('id').eq('business_id', businessId).ilike('name', clean).limit(1);
  if (error) throw error;
  if (data[0]) return data[0].id;
  const created = await supabase.from('customers').insert({ business_id: businessId, name: clean }).select('id').single();
  if (created.error) throw created.error;
  return created.data.id;
}

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Hooks de datos del negocio actual.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listOrders, listVariantStock, type Database, type OrderStatus, type StockStatus, type Tables } from '@inv3d/core';
import { useBusiness } from './session';
import { supabase } from './supabase';

type TableName = keyof Database['public']['Tables'];
type ViewName = keyof Database['public']['Views'];

// Cliente sin tipar para las consultas genéricas por nombre de tabla (los tipos de
// supabase-js no resuelven bien un nombre de tabla genérico).
const untyped = () => supabase as unknown as SupabaseClient;

export function useTable<T extends TableName>(table: T, order: string = 'name') {
  const business = useBusiness();
  return useQuery({
    queryKey: ['table', table, business.id, order],
    queryFn: async () => {
      const { data, error } = await untyped().from(table).select('*').eq('business_id', business.id).order(order);
      if (error) throw error;
      return data as Tables<T>[];
    },
  });
}

export function useView<T extends ViewName>(view: T) {
  const business = useBusiness();
  return useQuery({
    queryKey: ['view', view, business.id],
    queryFn: async () => {
      const { data, error } = await untyped().from(view).select('*').eq('business_id', business.id);
      if (error) throw error;
      return data as Database['public']['Views'][T]['Row'][];
    },
  });
}

export function useVariantStock() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['variant_stock', business.id],
    queryFn: () => listVariantStock(supabase, business.id),
  });
}

export function useOrders() {
  const business = useBusiness();
  return useQuery({ queryKey: ['orders', business.id], queryFn: () => listOrders(supabase, business.id) });
}

export const OPEN_ORDER_STATUSES: OrderStatus[] = ['pending', 'in_production', 'ready'];
export const ALERT_STATUSES: StockStatus[] = ['low', 'out_of_stock', 'review'];

/** Lo que espera atención hoy: se muestra en la navegación y en Inicio. */
export function useWorkload() {
  const stock = useVariantStock();
  const orders = useOrders();
  const today = new Date().toLocaleDateString('sv-SE');
  const variants = stock.data ?? [];
  const open = (orders.data ?? []).filter((o) => OPEN_ORDER_STATUSES.includes(o.status));
  return {
    stock,
    orders,
    openOrders: open,
    overdueOrders: open.filter((o) => o.due_on && o.due_on < today),
    stockAlerts: variants.filter((v) => v.active && ALERT_STATUSES.includes(v.status)),
    toPrint: variants.filter((v) => v.to_print > 0),
    unitsToPrint: variants.reduce((s, v) => s + Math.max(v.to_print, 0), 0),
  };
}

export function useSettings() {
  const business = useBusiness();
  return useQuery({
    queryKey: ['table', 'business_settings', business.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('business_settings').select('*').eq('business_id', business.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Mutación que, al terminar bien, refresca todos los datos (el negocio es chico). */
export function useSaveMutation<TVars, TResult = unknown>(fn: (vars: TVars) => Promise<TResult>, onSuccess?: (result: TResult) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (result) => {
      await queryClient.invalidateQueries();
      onSuccess?.(result);
    },
  });
}

/** insert / update / delete genéricos sobre una tabla del negocio. */
export function tableApi<T extends TableName>(table: T, businessId: string) {
  return {
    async insert(values: Partial<Tables<T>>) {
      const { error } = await untyped().from(table).insert({ ...values, business_id: businessId });
      if (error) throw new Error(friendlyError(error.message));
    },
    async update(id: string, values: Partial<Tables<T>>) {
      const { error } = await untyped().from(table).update(values as Record<string, unknown>).eq('id', id);
      if (error) throw new Error(friendlyError(error.message));
    },
    async remove(id: string) {
      const { error, count } = await untyped().from(table).delete({ count: 'exact' }).eq('id', id);
      if (error) throw new Error(friendlyError(error.message));
      if (count === 0) throw new Error('No tenés permiso para borrar esto (sólo dueño o administrador).');
    },
  };
}

export function friendlyError(message: string): string {
  if (message.includes('duplicate key')) return 'Ya existe un registro con ese nombre o código.';
  if (message.includes('violates foreign key')) return 'No se puede borrar: está en uso. Podés desactivarlo.';
  if (message.includes('violates check constraint')) return 'Algún valor no es válido.';
  return message;
}

export const today = () => new Date().toLocaleDateString('sv-SE');

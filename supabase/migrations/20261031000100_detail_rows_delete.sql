-- Las filas de detalle (ítems de un pedido, materiales e insumos de una receta, colores de una
-- variante, etiquetas de un producto) se reemplazan al editar el registro principal, así que
-- cualquier miembro tiene que poder borrarlas, no sólo owner/admin.

do $$
declare
  t text;
begin
  foreach t in array array['order_items', 'recipe_materials', 'recipe_supplies', 'variant_colors', 'product_tags'] loop
    execute format('drop policy "owner/admin borran" on public.%I', t);
    execute format(
      'create policy "miembros borran" on public.%I for delete to authenticated
         using (private.is_member(business_id))', t);
  end loop;
end;
$$;

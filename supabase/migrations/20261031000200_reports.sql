-- Vistas para reportes y clientes.

-- Una fila por línea de venta completada, con el descuento y las comisiones de la venta
-- repartidos en proporción al importe de cada línea. Sumando net_amount por cualquier
-- dimensión (producto, canal, color, cliente, mes) se obtiene lo facturado.
create view public.sale_lines with (security_invoker = true) as
select
  si.id,
  si.business_id,
  s.id as sale_id,
  s.number as sale_number,
  s.sold_on,
  date_trunc('month', s.sold_on)::date as month,
  s.customer_id,
  s.channel_id,
  s.payment_method_id,
  si.variant_id,
  v.product_id,
  p.category_id,
  (select vc.color_id from public.variant_colors vc where vc.variant_id = si.variant_id and vc.position = 1) as main_color_id,
  si.description,
  si.quantity,
  si.line_total as gross_amount,
  case when s.subtotal > 0 then si.line_total * s.total / s.subtotal else 0 end as net_amount,
  case when s.subtotal > 0 then si.line_total * s.fee_amount / s.subtotal else 0 end as fee_amount,
  si.quantity * si.unit_cost as cost
from public.sale_items si
join public.sales s on s.id = si.sale_id and s.status = 'completed'
left join public.variants v on v.id = si.variant_id
left join public.products p on p.id = v.product_id;

-- Clientes con su resumen de compras.
create view public.customer_summary with (security_invoker = true) as
select
  c.id as customer_id,
  c.business_id,
  c.name,
  c.phone,
  c.email,
  c.instagram,
  c.notes,
  c.created_at,
  count(s.id)::integer as purchases,
  coalesce(sum(s.total), 0) as total_spent,
  max(s.sold_on) as last_purchase_on,
  (
    select count(*)::integer from public.orders o
    where o.customer_id = c.id and o.status in ('pending', 'in_production', 'ready')
  ) as open_orders
from public.customers c
left join public.sales s on s.customer_id = c.id and s.status = 'completed'
group by c.id;

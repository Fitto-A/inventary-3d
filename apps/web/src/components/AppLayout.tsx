import { useState, type ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import clsx from 'clsx';
import {
  Boxes,
  Calculator,
  ChartColumn,
  ClipboardList,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Printer,
  Settings,
  ShoppingCart,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useWorkload } from '../lib/data';
import { useSession } from '../lib/session';
import { ThemeToggle } from './ui';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Lo que se usa todos los días va arriba, en bloques grandes con su estado. */
const DAILY = {
  sell: { to: '/vender', label: 'Vender', icon: ShoppingCart },
  print: { to: '/produccion', label: 'Producción', icon: Printer },
  orders: { to: '/pedidos', label: 'Pedidos', icon: ClipboardList },
  stock: { to: '/stock', label: 'Stock', icon: Boxes },
} satisfies Record<string, NavItem>;

export const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Catálogo y costos',
    items: [
      { to: '/catalogo', label: 'Catálogo', icon: Package },
      { to: '/costos', label: 'Costos', icon: Calculator },
      { to: '/materiales', label: 'Materiales', icon: Layers },
    ],
  },
  {
    title: 'Negocio',
    items: [
      { to: '/clientes', label: 'Clientes', icon: Users },
      { to: '/reportes', label: 'Reportes', icon: ChartColumn },
      { to: '/configuracion', label: 'Configuración', icon: Settings },
    ],
  },
];

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function DailyTile({ item, status, urgent, primary, onNavigate }: { item: NavItem; status: ReactNode; urgent?: boolean; primary?: boolean; onNavigate?: () => void }) {
  const { to, label, icon: Icon } = item;
  return (
    <NavLink
      to={to}
      onClick={onNavigate}
      className={({ isActive }) =>
        clsx(
          'flex min-h-[5.5rem] flex-col justify-between rounded-xl border p-3 transition-colors',
          isActive
            ? 'border-ink bg-ink text-surface'
            : primary
              ? 'border-brand-500 bg-brand-500 text-on-brand hover:bg-brand-600'
              : 'border-line bg-raised text-ink hover:border-ink/30',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className="size-5" strokeWidth={2} />
          <span>
            <span className="block text-sm leading-tight font-semibold">{label}</span>
            <span
              className={clsx(
                'block truncate text-xs leading-tight',
                isActive || primary ? 'opacity-80' : urgent ? 'font-semibold text-danger' : 'text-muted',
              )}
            >
              {status}
            </span>
          </span>
        </>
      )}
    </NavLink>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { business, businesses, selectBusiness, session, signOut } = useSession();
  const work = useWorkload();

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    clsx(
      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
      isActive ? 'bg-raised text-ink ring-1 ring-line' : 'text-muted hover:bg-raised hover:text-ink',
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <img src="/favicon.svg" alt="" className="size-9" />
        <div className="min-w-0">
          <p className="font-display text-base leading-tight font-bold">Capas 3D</p>
          {businesses.length > 1 ? (
            <select
              aria-label="Negocio"
              value={business?.id}
              onChange={(e) => selectBusiness(e.target.value)}
              className="-ml-1 max-w-full truncate rounded bg-transparent text-xs text-muted"
            >
              {businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-xs text-muted">{business?.name}</p>
          )}
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        <div className="space-y-2">
          <NavLink to="/" end onClick={onNavigate} className={linkClass}>
            <LayoutDashboard className="size-4.5" />
            Inicio
          </NavLink>
          <div className="grid grid-cols-2 gap-2">
            <DailyTile item={DAILY.sell} status="Nueva venta" primary onNavigate={onNavigate} />
            <DailyTile
              item={DAILY.print}
              status={work.unitsToPrint ? `${work.unitsToPrint} u. a imprimir` : 'Cargar impresión'}
              onNavigate={onNavigate}
            />
            <DailyTile
              item={DAILY.orders}
              status={
                work.overdueOrders.length
                  ? plural(work.overdueOrders.length, 'atrasado', 'atrasados')
                  : work.openOrders.length
                    ? plural(work.openOrders.length, 'abierto', 'abiertos')
                    : 'Sin pendientes'
              }
              urgent={work.overdueOrders.length > 0}
              onNavigate={onNavigate}
            />
            <DailyTile
              item={DAILY.stock}
              status={work.stockAlerts.length ? plural(work.stockAlerts.length, 'alerta', 'alertas') : 'Todo en orden'}
              onNavigate={onNavigate}
            />
          </div>
        </div>

        {NAV_SECTIONS.map((section) => (
          <div key={section.title}>
            <p className="mb-1 px-3 text-xs font-semibold text-muted">{section.title}</p>
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink to={to} onClick={onNavigate} className={linkClass}>
                    <Icon className="size-4.5" strokeWidth={2} />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <p className="truncate px-3 pb-2 text-xs text-muted">{session?.user.email}</p>
        <ThemeToggle
          withLabel
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-raised hover:text-ink"
        />
        <button
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-raised hover:text-ink"
        >
          <LogOut className="size-4.5" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

export function AppLayout() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-full">
      <aside className="hidden w-68 shrink-0 border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-backdrop" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl">
            <button
              aria-label="Cerrar menú"
              onClick={() => setOpen(false)}
              className="absolute top-5 right-3 rounded-lg p-1 text-muted hover:bg-raised"
            >
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:hidden">
          <button aria-label="Abrir menú" onClick={() => setOpen(true)} className="rounded-lg p-1 text-muted hover:bg-raised">
            <Menu className="size-5" />
          </button>
          <img src="/favicon.svg" alt="" className="size-6" />
          <span className="flex-1 font-display font-bold">Capas 3D</span>
          <ThemeToggle className="rounded-lg p-1 text-muted hover:bg-raised hover:text-ink" />
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

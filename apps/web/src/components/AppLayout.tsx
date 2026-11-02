import { useState } from 'react';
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
import { useSession } from '../lib/session';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_SECTIONS: { title?: string; items: NavItem[] }[] = [
  {
    items: [{ to: '/', label: 'Inicio', icon: LayoutDashboard }],
  },
  {
    title: 'Día a día',
    items: [
      { to: '/vender', label: 'Vender', icon: ShoppingCart },
      { to: '/produccion', label: 'Producción', icon: Printer },
      { to: '/pedidos', label: 'Pedidos', icon: ClipboardList },
      { to: '/stock', label: 'Stock', icon: Boxes },
    ],
  },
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

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { business, businesses, selectBusiness, session, signOut } = useSession();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <img src="/favicon.svg" alt="" className="size-8" />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Inventario 3D</p>
          {businesses.length > 1 ? (
            <select
              aria-label="Negocio"
              value={business?.id}
              onChange={(e) => selectBusiness(e.target.value)}
              className="-ml-1 max-w-full truncate bg-transparent text-xs text-muted focus:outline-none"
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

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2">
        {NAV_SECTIONS.map((section, i) => (
          <div key={i}>
            {section.title && (
              <p className="mb-1 px-3 text-xs font-medium uppercase tracking-wide text-muted/80">{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        isActive ? 'bg-brand-50 text-brand-700' : 'text-muted hover:bg-canvas hover:text-ink',
                      )
                    }
                  >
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
        <button
          onClick={signOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-canvas hover:text-ink"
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
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface lg:block">
        <Sidebar />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-surface shadow-xl">
            <button
              aria-label="Cerrar menú"
              onClick={() => setOpen(false)}
              className="absolute right-3 top-5 rounded-lg p-1 text-muted hover:bg-canvas"
            >
              <X className="size-5" />
            </button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:hidden">
          <button aria-label="Abrir menú" onClick={() => setOpen(true)} className="rounded-lg p-1 text-muted hover:bg-canvas">
            <Menu className="size-5" />
          </button>
          <img src="/favicon.svg" alt="" className="size-6" />
          <span className="text-sm font-semibold">Inventario 3D</span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

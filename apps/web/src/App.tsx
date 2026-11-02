import { BrowserRouter, Route, Routes } from 'react-router';
import { AppLayout } from './components/AppLayout';
import { useSession } from './lib/session';
import { LoginPage, OnboardingPage } from './routes/AuthPages';
import { CatalogPage } from './routes/catalog/CatalogPage';
import { ProductPage } from './routes/catalog/ProductPage';
import { CostsPage } from './routes/costs/CostsPage';
import { CustomersPage } from './routes/customers/CustomersPage';
import { RecipesPage } from './routes/costs/RecipesPage';
import { DashboardPage } from './routes/DashboardPage';
import { MaterialsPage } from './routes/materials/MaterialsPage';
import { OrdersPage } from './routes/orders/OrdersPage';
import { PlaceholderPage } from './routes/PlaceholderPage';
import { ProductionPage } from './routes/production/ProductionPage';
import { ReportsPage } from './routes/reports/ReportsPage';
import { SellPage } from './routes/sell/SellPage';
import { SettingsPage } from './routes/settings/SettingsPage';
import { StockPage } from './routes/StockPage';

export function App() {
  const { session, business, loading } = useSession();

  if (loading) {
    return <div className="flex h-full items-center justify-center text-sm text-muted">Cargando…</div>;
  }
  if (!session) return <LoginPage />;
  if (!business) return <OnboardingPage />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="vender" element={<SellPage />} />
          <Route path="produccion" element={<ProductionPage />} />
          <Route path="pedidos" element={<OrdersPage />} />
          <Route path="stock" element={<StockPage />} />
          <Route path="catalogo" element={<CatalogPage />} />
          <Route path="catalogo/:productId" element={<ProductPage />} />
          <Route path="costos" element={<CostsPage />} />
          <Route path="costos/:productId" element={<RecipesPage />} />
          <Route path="materiales" element={<MaterialsPage />} />
          <Route path="configuracion" element={<SettingsPage />} />
          <Route path="clientes" element={<CustomersPage />} />
          <Route path="reportes" element={<ReportsPage />} />
          <Route path="*" element={<PlaceholderPage title="No encontrado" description="Esta página no existe." />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

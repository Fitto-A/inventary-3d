import { useCallback, useEffect, useSyncExternalStore } from 'react';

/**
 * Tema claro/oscuro del panel. La elección del usuario se guarda en localStorage; si no eligió
 * nada se sigue al sistema. El tema se aplica como `data-theme` en <html> y los colores salen de
 * las variables de src/index.css. index.html repite la lectura inicial para no pintar con el tema
 * equivocado antes de que cargue React: si cambiás la clave, cambiala también ahí.
 */
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'inv3d-theme';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');

function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function resolveTheme(): Theme {
  return storedTheme() ?? (media().matches ? 'dark' : 'light');
}

const listeners = new Set<() => void>();

function apply() {
  document.documentElement.dataset.theme = resolveTheme();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const current = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light') as Theme;

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Sin almacenamiento (modo privado, bloqueado): el cambio dura hasta recargar.
    document.documentElement.dataset.theme = theme;
    listeners.forEach((l) => l());
    return;
  }
  apply();
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current);

  useEffect(() => {
    apply();
    // Si el usuario no eligió, seguir los cambios del sistema; y sincronizar otras pestañas.
    const mq = media();
    const onStorage = (e: StorageEvent) => e.key === THEME_STORAGE_KEY && apply();
    mq.addEventListener('change', apply);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', apply);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const toggle = useCallback(() => setTheme(current() === 'dark' ? 'light' : 'dark'), []);
  return { theme, toggle };
}

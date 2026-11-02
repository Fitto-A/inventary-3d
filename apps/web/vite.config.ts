import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  // ExcelJS (~930 kB) va en un chunk aparte que sólo se carga al importar una planilla.
  build: { chunkSizeWarningLimit: 1000 },
});

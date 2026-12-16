import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envPrefix: ['VITE_', 'REACT_APP_'],
  server: { port: 3000, open: true },
  preview: { port: 3000 },
  build: { outDir: 'build', assetsDir: 'static' },
});

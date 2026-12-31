import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const rootDir = fileURLToPath(new URL('../../', import.meta.url));
  const api = `http://127.0.0.1:${loadEnv(mode, rootDir, 'PORT')['PORT'] || 4310}`;
  return {
    plugins: [react()],
    // /demo yalnız örnek veri modunda (npm run demo) poster sunar.
    server: { proxy: { '/api': api, '/demo': api } },
  };
});

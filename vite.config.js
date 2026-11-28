import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { cwd } from 'node:process';
import { sessionProxy } from './server/sessionProxy.mjs';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, cwd(), '');
  const instalar = server => {
    server.middlewares.use(sessionProxy(env.TORRE_GATEWAY_URL || env.VITE_API_URL || 'http://localhost:8080/api/v1',
      env.TORRE_COOKIE_SECURE === 'true'));
  };
  return { plugins: [react(), { name: 'torre-sesion', configureServer: instalar, configurePreviewServer: instalar }] };
});

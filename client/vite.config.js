import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function resolveProxyTarget() {
  if (process.env.VITE_PROXY_TARGET) return process.env.VITE_PROXY_TARGET;
  try {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const serverEnv = fs.readFileSync(path.resolve(dir, '../server/.env'), 'utf8');
    const match = serverEnv.match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
    if (match?.[1]) return `http://localhost:${match[1]}`;
  } catch {
    // Fall back to default port when server/.env is absent (e.g. Docker build).
  }
  return 'http://localhost:5000';
}

const proxyTarget = resolveProxyTarget();

// In development the API is proxied so auth cookies are same-origin.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: proxyTarget, changeOrigin: true },
      '/socket.io': { target: proxyTarget, ws: true, changeOrigin: true },
    },
  },
});

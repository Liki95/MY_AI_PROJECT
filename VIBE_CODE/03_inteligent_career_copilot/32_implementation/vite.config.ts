import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleAiHttp, readJsonBody } from './server/http';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Local /api/ai endpoint for `vite` and `vite preview` (same handler as the Vercel function).
 * GEMINI_API_KEY is read from <impl>/.env, then VIBE_CODE/.env — and stays on the server.
 */
function aiApi(mode: string): Plugin {
  const dirs = [here, path.resolve(here, '..', '..')];
  const pick = (name: string) => {
    for (const d of dirs) {
      const v = loadEnv(mode, d, '')[name];
      if (v) return v;
    }
    return process.env[name];
  };
  const key = pick('GEMINI_API_KEY');
  const model = pick('GEMINI_MODEL');
  if (model && !process.env.GEMINI_MODEL) process.env.GEMINI_MODEL = model;

  const middleware = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/ai') return next();
    await handleAiHttp(req, res, key, () => readJsonBody(req));
  };
  return {
    name: 'career-copilot-ai-api',
    configureServer: (s) => void s.middlewares.use(middleware),
    configurePreviewServer: (s) => void s.middlewares.use(middleware),
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), aiApi(mode)],
  resolve: { alias: { '@': path.resolve(here, 'src') } },
  server: { port: 5180, host: '127.0.0.1' },
  preview: { port: 5180, host: '127.0.0.1' },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          charts: ['recharts'],
          dnd: ['@dnd-kit/core'],
        },
      },
    },
  },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
}));

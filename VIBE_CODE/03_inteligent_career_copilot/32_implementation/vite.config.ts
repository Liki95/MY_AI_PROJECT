import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleAiHttp, readJsonBody } from './server/http';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Local /api/ai endpoint for `vite` and `vite preview`.
 * Never reads shared GEMINI_API_KEY / OPENAI_API_KEY from `.env`; accepts only device-supplied personal keys per request.
 */
function aiApi(): Plugin {
  const middleware = async (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0];
    if (url !== '/api/ai') return next();
    await handleAiHttp(req, res, undefined, () => readJsonBody(req));
  };
  return {
    name: 'career-copilot-ai-api',
    configureServer: (s) => void s.middlewares.use(middleware),
    configurePreviewServer: (s) => void s.middlewares.use(middleware),
  };
}

export default defineConfig(() => ({
  plugins: [react(), aiApi()],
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

import type { IncomingMessage, ServerResponse } from 'node:http';
import { aiStatus, rateLimited, runAiTask } from './gemini.js';

/** Framework-agnostic HTTP handler shared by the Vite dev/preview server and Vercel. Never falls back to any shared server key. */
export async function handleAiHttp(
  req: { method?: string; headers: IncomingMessage['headers']; socket?: { remoteAddress?: string }; body?: unknown },
  res: Pick<ServerResponse, 'statusCode' | 'setHeader' | 'end'>,
  _unusedServerKey?: string,
  readBody?: () => Promise<unknown>,
) {
  const send = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(JSON.stringify(body));
  };

  const hdrKey = req.headers['x-gemini-api-key'];
  const personalKey = Array.isArray(hdrKey) ? hdrKey[0] : hdrKey;

  if (req.method === 'GET') return send(200, aiStatus(personalKey));
  if (req.method !== 'POST') return send(405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Use GET or POST.' } });

  const fwd = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown';
  if (rateLimited(ip)) return send(429, { error: { code: 'RATE_LIMITED', message: 'Too many AI requests. Please wait a minute.' } });

  let body: unknown = req.body;
  if (body === undefined && readBody) {
    try {
      body = await readBody();
    } catch {
      return send(400, { error: { code: 'INVALID_INPUT', message: 'Malformed or oversized request body.' } });
    }
  }
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return send(400, { error: { code: 'INVALID_INPUT', message: 'Malformed JSON.' } });
    }
  }
  const b = (body && typeof body === 'object' ? body : {}) as { task?: unknown; payload?: unknown; model?: unknown; temperature?: unknown };
  const preferredModel = typeof b.model === 'string' && b.model.trim() ? b.model.trim() : undefined;
  const temperature = typeof b.temperature === 'number' && b.temperature >= 0 && b.temperature <= 1 ? b.temperature : 0.2;
  const result = await runAiTask(personalKey, b.task, b.payload, preferredModel, temperature);
  return send(result.status, result.body);
}

/** Reads a JSON body with a hard size cap (200 KB). */
export function readJsonBody(req: IncomingMessage, limit = 200_000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

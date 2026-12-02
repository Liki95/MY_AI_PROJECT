import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAiHttp } from '../server/http.js';

// Vercel serverless function: optional Gemini gateway. The key lives only in the server environment.
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  await handleAiHttp(req, res, process.env.GEMINI_API_KEY);
}

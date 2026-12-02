import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleAiHttp } from '../server/http.js';

// Vercel serverless function: stateless Personal Gemini proxy (never uses any shared server API key).
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  await handleAiHttp(req, res);
}

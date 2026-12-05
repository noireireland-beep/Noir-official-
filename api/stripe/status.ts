import type { IncomingMessage, ServerResponse } from 'node:http';
import { getSafeStripeStatus } from '../../src/server/stripe-service.js';

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: IncomingMessage & { method?: string },
  res: ServerResponse
): Promise<void> {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    sendJson(res, 405, {
      success: false,
      error: `Method ${req.method || 'UNKNOWN'} not allowed. Use GET.`,
    });
    return;
  }

  try {
    sendJson(res, 200, {
      success: true,
      ...getSafeStripeStatus(),
    });
  } catch (err: unknown) {
    console.error('Unhandled error in /api/stripe/status:', err);
    sendJson(res, 500, {
      success: false,
      error: err instanceof Error ? err.message : 'Unable to check Stripe status.',
    });
  }
}

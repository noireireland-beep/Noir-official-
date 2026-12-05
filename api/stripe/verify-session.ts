import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAndFinalizeStripePayment } from '../../src/server/orders-service.js';

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function resolveRequestOrigin(
  req: IncomingMessage & { headers: Record<string, string | string[] | undefined> }
): string {
  const originHeader = req.headers.origin;
  if (typeof originHeader === 'string' && /^https?:\/\/[^/\s]+$/i.test(originHeader.trim())) {
    return originHeader.trim().replace(/\/+$/, '');
  }

  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : '') ||
    (typeof req.headers.host === 'string' ? req.headers.host.trim() : '') ||
    'www.noireofficial.ie';

  const forwardedProto = req.headers['x-forwarded-proto'];
  const isLocalHost = host.startsWith('localhost') || host.startsWith('127.0.0.1');
  const protocol =
    typeof forwardedProto === 'string'
      ? forwardedProto.split(',')[0].trim()
      : isLocalHost
      ? 'http'
      : 'https';

  return `${protocol}://${host}`;
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false }> {
  let raw: unknown = req.body;
  if (
    typeof raw === 'undefined' &&
    !req.readableEnded &&
    typeof req[Symbol.asyncIterator] === 'function'
  ) {
    const buffers: Buffer[] = [];
    for await (const chunk of req) {
      buffers.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    raw = Buffer.concat(buffers).toString('utf8');
  }
  if (Buffer.isBuffer(raw)) {
    raw = raw.toString('utf8');
  }
  if (typeof raw === 'string') {
    try {
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        ok: true,
        data: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {},
      };
    } catch {
      return { ok: false };
    }
  }
  if (raw && typeof raw === 'object') {
    return { ok: true, data: raw as Record<string, unknown> };
  }
  return { ok: true, data: {} };
}

export default async function handler(
  req: IncomingMessage & {
    body?: unknown;
    headers: Record<string, string | string[] | undefined>;
    method?: string;
  },
  res: ServerResponse
): Promise<void> {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    sendJson(res, 405, {
      success: false,
      paid: false,
      error: `Method ${req.method || 'UNKNOWN'} not allowed. Use POST.`,
    });
    return;
  }

  try {
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      sendJson(res, 400, {
        success: false,
        paid: false,
        error: 'Malformed JSON payload.',
      });
      return;
    }

    const body = bodyResult.data;
    const result = await verifyAndFinalizeStripePayment({
      sessionId: String(body.sessionId || ''),
      orderReference: typeof body.orderReference === 'string' ? body.orderReference : undefined,
      baseUrl: resolveRequestOrigin(req),
    });

    if (!result.success || !result.order) {
      sendJson(res, result.statusCode || 400, {
        success: false,
        paid: result.paid,
        error: result.error || 'Unable to verify Stripe payment.',
      });
      return;
    }

    sendJson(res, 200, {
      success: true,
      paid: true,
      alreadyPaid: Boolean(result.alreadyPaid),
      order: {
        orderReference: result.order.orderReference,
        customer: result.order.customer,
        items: result.order.items,
        financials: result.order.financials,
        paymentMethod: result.order.paymentMethod,
        paymentStatus: result.order.paymentStatus,
        stripeSessionId: result.order.stripeSessionId,
        orderStatus: result.order.orderStatus,
        createdAt: result.order.createdAt,
      },
    });
  } catch (err: unknown) {
    console.error('Unhandled error in /api/stripe/verify-session:', err);
    sendJson(res, 500, {
      success: false,
      paid: false,
      error: err instanceof Error ? err.message : 'Internal error verifying Stripe payment.',
    });
  }
}

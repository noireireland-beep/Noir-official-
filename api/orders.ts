import type { IncomingMessage, ServerResponse } from 'node:http';
import { createOrder } from '../src/server/orders-service.js';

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
): Promise<{ ok: true; data: unknown } | { ok: false }> {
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
      return { ok: true, data: raw ? JSON.parse(raw) : {} };
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, data: raw };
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
      error: `Method ${req.method || 'UNKNOWN'} not allowed. Use POST.`,
    });
    return;
  }

  try {
    const bodyResult = await readJsonBody(req);
    if (!bodyResult.ok) {
      sendJson(res, 400, {
        success: false,
        error: 'Invalid JSON request body.',
        errors: ['Invalid JSON request body.'],
      });
      return;
    }

    const baseUrl = resolveRequestOrigin(req);
    const result = await createOrder(bodyResult.data, baseUrl);

    if (!result.success || !result.order) {
      const errorList = result.errors?.length
        ? result.errors
        : [result.error || 'Order placement failed.'];
      sendJson(res, result.statusCode || 400, {
        success: false,
        error: result.error || errorList.join(' '),
        errors: errorList,
      });
      return;
    }

    const order = result.order;
    sendJson(res, 201, {
      success: true,
      orderId: order.id,
      orderReference: order.orderReference,
      stripeSessionId: order.stripeSessionId,
      checkoutUrl: order.checkoutUrl,
      order: {
        orderReference: order.orderReference,
        customer: order.customer,
        items: order.items,
        financials: order.financials,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        stripeSessionId: order.stripeSessionId,
        checkoutUrl: order.checkoutUrl,
        orderStatus: order.orderStatus,
        createdAt: order.createdAt,
      },
    });
  } catch (err: unknown) {
    console.error('Unhandled checkout error in /api/orders:', err);
    const message =
      err instanceof Error ? err.message : 'Internal order placement error.';
    sendJson(res, 500, {
      success: false,
      error: message,
    });
  }
}

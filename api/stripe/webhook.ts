import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  verifyAndFinalizeStripePayment,
  cancelAndReleaseStripeOrder,
} from '../../src/server/orders-service.js';
import { verifyStripeWebhookSignature } from '../../src/server/stripe-service.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Stripe-Signature');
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

async function resolveRawWebhookBody(
  req: IncomingMessage & { rawBody?: unknown; body?: unknown }
): Promise<string> {
  if (typeof req.rawBody === 'string') {
    return req.rawBody;
  }
  if (Buffer.isBuffer(req.rawBody)) {
    return req.rawBody.toString('utf8');
  }

  if (typeof req.read === 'function') {
    const syncChunks: Buffer[] = [];
    let chunk: unknown;
    while ((chunk = req.read()) !== null) {
      syncChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    if (syncChunks.length > 0) {
      return Buffer.concat(syncChunks).toString('utf8');
    }
  }

  if (
    !req.readableEnded &&
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    typeof req[Symbol.asyncIterator] === 'function'
  ) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (chunks.length > 0) {
      return Buffer.concat(chunks).toString('utf8');
    }
  }

  if (Buffer.isBuffer(req.body)) {
    return req.body.toString('utf8');
  }
  if (typeof req.body === 'string') {
    return req.body;
  }
  if (req.body && typeof req.body === 'object') {
    return JSON.stringify(req.body);
  }
  return '';
}

export default async function handler(
  req: IncomingMessage & {
    rawBody?: unknown;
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
    const rawBody = await resolveRawWebhookBody(req);
    const sigHeader =
      typeof req.headers['stripe-signature'] === 'string'
        ? req.headers['stripe-signature']
        : undefined;

    const sigCheck = verifyStripeWebhookSignature({
      rawBody,
      signatureHeader: sigHeader,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    });

    if (!sigCheck.valid) {
      sendJson(res, 400, { success: false, error: sigCheck.error });
      return;
    }

    const event = (rawBody ? JSON.parse(rawBody) : {}) as {
      type?: string;
      data?: {
        object?: { id?: string; metadata?: Record<string, string>; client_reference_id?: string };
      };
    };

    const sessionObj = event?.data?.object;
    const sessionId = sessionObj?.id;
    const orderReference = sessionObj?.metadata?.orderReference || sessionObj?.client_reference_id;

    if (
      (event?.type === 'checkout.session.completed' ||
        event?.type === 'checkout.session.async_payment_succeeded') &&
      sessionId
    ) {
      await verifyAndFinalizeStripePayment({
        sessionId,
        orderReference,
        baseUrl: resolveRequestOrigin(req),
      });
    } else if (
      (event?.type === 'checkout.session.expired' ||
        event?.type === 'checkout.session.async_payment_failed') &&
      (sessionId || orderReference)
    ) {
      await cancelAndReleaseStripeOrder({
        sessionId,
        orderReference,
        baseUrl: resolveRequestOrigin(req),
      });
    }

    sendJson(res, 200, { received: true });
  } catch (err: unknown) {
    console.error('Unhandled error in /api/stripe/webhook:', err);
    sendJson(res, 400, {
      success: false,
      error: err instanceof Error ? err.message : 'Invalid Stripe webhook payload.',
    });
  }
}

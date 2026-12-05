import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  verifyAdminRequest,
  getAdminDashboardStats,
  listAdminOrders,
  updateOrderStatus,
  reconcileCodSettlement,
  ADMIN_ALLOWLIST,
  ADMIN_CONFIGURED_PASSWORD,
  createAdminSessionToken,
} from '../src/server/admin-service.js';
import { isPlaceholderEnvValue } from '../src/server/firebase-admin.js';
import {
  getInventorySnapshot,
  getOrderById,
  getNotificationJobsForOrder,
} from '../src/server/storage-store.js';
import { resendCustomerEmail } from '../src/server/notifications.js';
import {
  createOrder,
  verifyAndFinalizeStripePayment,
  cancelAndReleaseStripeOrder,
} from '../src/server/orders-service.js';
import { getSafeStripeStatus } from '../src/server/stripe-service.js';

type ApiRequest = IncomingMessage & {
  url?: string;
  method?: string;
  body?: unknown;
  rawBody?: unknown;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
};

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Stripe-Signature');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

function resolveRequestOrigin(req: ApiRequest): string {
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
  req: ApiRequest
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false }> {
  let raw: unknown = req.body;
  if (
    typeof raw === 'undefined' &&
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    req.method !== 'OPTIONS' &&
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

function getParsedUrl(req: ApiRequest): URL {
  try {
    return new URL(req.url || '/', 'http://localhost');
  } catch {
    return new URL('/', 'http://localhost');
  }
}

function getQueryParam(req: ApiRequest, parsedUrl: URL, key: string): string | undefined {
  const fromSearch = parsedUrl.searchParams.get(key);
  if (fromSearch !== null) return fromSearch;
  const fromQuery = req.query?.[key];
  if (Array.isArray(fromQuery)) return fromQuery[0];
  if (typeof fromQuery === 'string') return fromQuery;
  return undefined;
}

function getSubPath(req: ApiRequest, parsedUrl: URL): string {
  const rawPathname = parsedUrl.pathname.replace(/\/+$/, '') || '/';
  const routeQuery = getQueryParam(req, parsedUrl, '__route');

  // When Vercel rewrites /api/(.*) -> /api/index?__route=$1, prefer __route if pathname became /api/index
  const isRewrittenIndex = rawPathname === '/api/index' || rawPathname === '/api/index.js';
  const isCatchAllTemplate = /(\[|%5B)\.\.\.route(\]|%5D)/i.test(rawPathname);

  if (routeQuery && (isRewrittenIndex || isCatchAllTemplate || !rawPathname.startsWith('/api/'))) {
    const normalized = routeQuery.replace(/^\/+|\/+$/g, '');
    return normalized ? `/${normalized}` : '/';
  }

  if (rawPathname.startsWith('/api') && !isCatchAllTemplate && !isRewrittenIndex) {
    return rawPathname.slice(4) || '/';
  }

  const routeParam = req.query?.['...route'] ?? req.query?.route;
  if (Array.isArray(routeParam) && routeParam.length > 0) {
    const joined = routeParam
      .map((segment) => String(segment).replace(/^\/+|\/+$/g, ''))
      .filter(Boolean)
      .join('/');
    return joined ? `/${joined}` : '/';
  }
  if (typeof routeParam === 'string' && routeParam.trim().length > 0) {
    const normalized = routeParam.trim().replace(/^\/+/, '');
    return normalized ? `/${normalized}` : '/';
  }

  return rawPathname.startsWith('/api') ? rawPathname.slice(4) || '/' : rawPathname;
}

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = getParsedUrl(req);
  const subPath = getSubPath(req, parsedUrl);
  const method = (req.method || 'GET').toUpperCase();

  try {
    // ── GET /api/inventory ────────────────────────────────────────────────────
    if (subPath === '/inventory' && method === 'GET') {
      const stock = await getInventorySnapshot();
      sendJson(res, 200, { success: true, stock });
      return;
    }

    // ── POST /api/orders ──────────────────────────────────────────────────────
    if (subPath === '/orders') {
      if (method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        sendJson(res, 405, {
          success: false,
          error: `Method ${method} not allowed. Use POST.`,
        });
        return;
      }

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
      return;
    }

    // ── GET /api/stripe/status ────────────────────────────────────────────────
    if (subPath === '/stripe/status' && method === 'GET') {
      sendJson(res, 200, {
        success: true,
        ...getSafeStripeStatus(),
      });
      return;
    }

    // ── POST /api/stripe/verify-session ───────────────────────────────────────
    if (subPath === '/stripe/verify-session' && method === 'POST') {
      const bodyResult = await readJsonBody(req);
      if (!bodyResult.ok) {
        sendJson(res, 400, { success: false, paid: false, error: 'Malformed JSON payload.' });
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
      return;
    }

    // ── POST /api/stripe/cancel-session ───────────────────────────────────────
    if (subPath === '/stripe/cancel-session' && method === 'POST') {
      const bodyResult = await readJsonBody(req);
      if (!bodyResult.ok) {
        sendJson(res, 400, { success: false, cancelled: false, error: 'Malformed JSON payload.' });
        return;
      }
      const body = bodyResult.data;
      const result = await cancelAndReleaseStripeOrder({
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        orderReference: typeof body.orderReference === 'string' ? body.orderReference : undefined,
        baseUrl: resolveRequestOrigin(req),
      });

      if (!result.success) {
        sendJson(res, result.statusCode || 400, {
          success: false,
          cancelled: false,
          alreadyPaid: Boolean(result.alreadyPaid),
          order: result.order,
          error: result.error || 'Unable to cancel reservation.',
        });
        return;
      }

      sendJson(res, 200, {
        success: true,
        cancelled: result.cancelled,
        orderReference: result.order?.orderReference,
      });
      return;
    }

    // ── POST /api/admin/login ─────────────────────────────────────────────────
    if (subPath === '/admin/login' && method === 'POST') {
      const bodyResult = await readJsonBody(req);
      if (!bodyResult.ok) {
        sendJson(res, 400, { success: false, error: 'Malformed JSON payload.' });
        return;
      }
      const body = bodyResult.data;
      const normalizedEmail = String(body.email || '')
        .trim()
        .toLowerCase();
      const password = String(body.password || '');

      if (!normalizedEmail) {
        sendJson(res, 400, {
          success: false,
          field: 'email',
          error: 'Archive administrator email is required.',
        });
        return;
      }

      if (!ADMIN_ALLOWLIST.map((e) => e.toLowerCase()).includes(normalizedEmail)) {
        sendJson(res, 401, {
          success: false,
          field: 'email',
          error: 'Unrecognized administrator credentials. Access denied.',
        });
        return;
      }

      if (!password) {
        sendJson(res, 400, {
          success: false,
          field: 'password',
          error: 'Archive security password is required.',
        });
        return;
      }

      if (password !== ADMIN_CONFIGURED_PASSWORD) {
        sendJson(res, 401, {
          success: false,
          field: 'password',
          error: 'Incorrect security key. Access denied.',
        });
        return;
      }

      const token = createAdminSessionToken(normalizedEmail);
      sendJson(res, 200, {
        success: true,
        token,
        user: {
          email: normalizedEmail,
          role: 'SUPER_ADMIN',
        },
      });
      return;
    }

    // ── PROTECTED ADMIN ROUTES ────────────────────────────────────────────────
    if (subPath.startsWith('/admin/')) {
      const authHeader =
        typeof req.headers.authorization === 'string'
          ? req.headers.authorization
          : undefined;
      const authCheck = await verifyAdminRequest(authHeader);

      if (!authCheck.authorized || !authCheck.context) {
        const isUnauthenticated =
          !authHeader ||
          Boolean(authCheck.error && authCheck.error.toLowerCase().includes('unauthorized'));
        sendJson(res, isUnauthenticated ? 401 : 403, {
          success: false,
          error: authCheck.error || 'Administrator authorization required.',
        });
        return;
      }

      // GET /api/admin/stats
      if (subPath === '/admin/stats' && method === 'GET') {
        const stats = await getAdminDashboardStats();
        sendJson(res, 200, { success: true, stats });
        return;
      }

      // GET /api/admin/orders
      if (subPath === '/admin/orders' && method === 'GET') {
        const status = getQueryParam(req, parsedUrl, 'status');
        const paymentStatus = getQueryParam(req, parsedUrl, 'paymentStatus');
        const search = getQueryParam(req, parsedUrl, 'search');
        const orders = await listAdminOrders({ status, paymentStatus, search });
        sendJson(res, 200, { success: true, orders });
        return;
      }

      // GET /api/admin/email-status
      if (subPath === '/admin/email-status' && method === 'GET') {
        const hasApiKey = !isPlaceholderEnvValue(process.env.RESEND_API_KEY);
        const fromEmail = !isPlaceholderEnvValue(process.env.RESEND_FROM_EMAIL)
          ? process.env.RESEND_FROM_EMAIL!.trim()
          : 'Atelier NOIRÉ <onboarding@resend.dev>';
        const isCustomDomain =
          fromEmail !== 'Atelier NOIRÉ <onboarding@resend.dev>' &&
          !fromEmail.includes('@resend.dev');

        sendJson(res, 200, {
          success: true,
          hasApiKey,
          fromEmail,
          isCustomDomain,
          mode: hasApiKey
            ? isCustomDomain
              ? 'LIVE_CUSTOM_DOMAIN'
              : 'LIVE_SANDBOX'
            : 'SIMULATION_LOGGED',
        });
        return;
      }

      // PATCH / POST /api/admin/status OR /api/admin/orders/:id/status
      const statusMatch = subPath.match(/^\/admin\/orders\/([^/]+)\/status$/);
      if (
        (statusMatch || subPath === '/admin/status') &&
        (method === 'PATCH' || method === 'POST')
      ) {
        const bodyResult = await readJsonBody(req);
        if (!bodyResult.ok) {
          sendJson(res, 400, { success: false, error: 'Malformed JSON' });
          return;
        }
        const body = bodyResult.data;
        const orderId = statusMatch
          ? decodeURIComponent(statusMatch[1])
          : String(body.orderId || getQueryParam(req, parsedUrl, 'id') || '');
        const status = typeof body.status === 'string' ? body.status : '';
        const note = typeof body.note === 'string' ? body.note : undefined;

        if (!orderId || !status) {
          sendJson(res, 400, { success: false, error: 'Missing orderId or status parameter.' });
          return;
        }

        const result = await updateOrderStatus(
          orderId,
          status as Parameters<typeof updateOrderStatus>[1],
          authCheck.context.email,
          note
        );
        if (!result.success) {
          sendJson(res, 400, { success: false, error: result.error });
          return;
        }
        sendJson(res, 200, { success: true, order: result.order });
        return;
      }

      // POST /api/admin/reconcile OR /api/admin/orders/:id/reconcile
      const reconcileMatch = subPath.match(/^\/admin\/orders\/([^/]+)\/reconcile$/);
      if ((reconcileMatch || subPath === '/admin/reconcile') && method === 'POST') {
        const bodyResult = await readJsonBody(req);
        if (!bodyResult.ok) {
          sendJson(res, 400, { success: false, error: 'Malformed JSON' });
          return;
        }
        const body = bodyResult.data;
        const orderId = reconcileMatch
          ? decodeURIComponent(reconcileMatch[1])
          : String(body.orderId || getQueryParam(req, parsedUrl, 'id') || '');

        if (!orderId) {
          sendJson(res, 400, { success: false, error: 'Missing orderId parameter.' });
          return;
        }

        const result = await reconcileCodSettlement(
          orderId,
          {
            courierName: String(body.courierName || ''),
            trackingNumber: String(body.trackingNumber || ''),
            actualCollectedEur: Number(body.actualCollectedEur) || 0,
            settlementStatus: String(
              body.settlementStatus || 'PENDING_COLLECTION'
            ) as Parameters<typeof reconcileCodSettlement>[1]['settlementStatus'],
            amountRemittedEur: Number(body.amountRemittedEur) || 0,
            remittanceDate:
              typeof body.remittanceDate === 'string' ? body.remittanceDate : undefined,
            reconciliationNotes:
              typeof body.reconciliationNotes === 'string'
                ? body.reconciliationNotes
                : undefined,
          },
          authCheck.context.email
        );

        if (!result.success) {
          sendJson(res, 400, { success: false, error: result.error });
          return;
        }
        sendJson(res, 200, {
          success: true,
          message: 'COD reconciliation recorded successfully.',
        });
        return;
      }

      // POST /api/admin/resend-email OR /api/admin/orders/:id/resend-email
      const resendMatch = subPath.match(/^\/admin\/orders\/([^/]+)\/resend-email$/);
      if ((resendMatch || subPath === '/admin/resend-email') && method === 'POST') {
        const bodyResult = await readJsonBody(req);
        if (!bodyResult.ok) {
          sendJson(res, 400, { success: false, error: 'Malformed JSON payload.' });
          return;
        }
        const body = bodyResult.data;
        const orderId = resendMatch
          ? decodeURIComponent(resendMatch[1])
          : String(
              body.orderId ||
                getQueryParam(req, parsedUrl, 'id') ||
                getQueryParam(req, parsedUrl, 'orderId') ||
                ''
            );

        if (!orderId) {
          sendJson(res, 400, { success: false, error: 'Missing orderId parameter.' });
          return;
        }

        const order = await getOrderById(orderId);
        if (!order) {
          sendJson(res, 404, { success: false, error: 'Order not found.' });
          return;
        }

        const result = await resendCustomerEmail({
          orderReference: order.orderReference,
          customer: order.customer,
          items: order.items,
          financials: order.financials,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          orderStatus: order.orderStatus,
          createdAt: order.createdAt,
        });
        const jobs = await getNotificationJobsForOrder(order.orderReference);

        sendJson(res, 200, {
          success: result.success,
          status: result.status,
          recipient: result.recipient,
          error: result.error,
          jobs,
        });
        return;
      }
    }

    sendJson(res, 404, {
      success: false,
      error: `API endpoint ${method} ${subPath} not found.`,
    });
  } catch (err: unknown) {
    console.error(`Unhandled error in /api${subPath}:`, err);
    const message = err instanceof Error ? err.message : 'Internal server error.';
    sendJson(res, 500, { success: false, error: message });
  }
}

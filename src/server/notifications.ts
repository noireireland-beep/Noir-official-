import {
  generateCustomerEmail,
  generateAdminEmail,
  type OrderEmailData,
} from './email-templates.js';
import { isPlaceholderEnvValue } from './firebase-admin.js';
import { recordNotificationJob } from './storage-store.js';

const ADMIN_EMAIL = 'noire.ireland@gmail.com';
const DEFAULT_FROM_EMAIL = 'Atelier NOIRÉ <onboarding@resend.dev>';
const RESEND_API_ENDPOINT = 'https://api.resend.com/emails';

interface ResendSendPayload {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
}

interface ResendSendResponse {
  id?: string;
  error?: { name?: string; message?: string };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getPreferredFromEmail(): string {
  const rawFrom = process.env.RESEND_FROM_EMAIL;
  return !isPlaceholderEnvValue(rawFrom) ? rawFrom!.trim() : DEFAULT_FROM_EMAIL;
}

async function postResendEmail(
  apiKey: string,
  payload: ResendSendPayload
): Promise<ResendSendResponse> {
  const response = await fetch(RESEND_API_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const body = (await response.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    message?: string;
  };

  if (!response.ok) {
    return {
      error: {
        name: body?.name || `http_${response.status}`,
        message: body?.message || `Resend API failed (${response.status}).`,
      },
    };
  }

  return { id: body?.id };
}

async function sendEmailViaResend(
  apiKey: string,
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<{
  success: boolean;
  error?: string;
  status: 'SENT' | 'FAILED' | 'QUEUED_PENDING_DOMAIN';
  recipientUsed: string;
}> {
  const preferredFrom = getPreferredFromEmail();
  const fallbackFrom = DEFAULT_FROM_EMAIL;

  let result = await postResendEmail(apiKey, {
    from: preferredFrom,
    to: [to],
    subject,
    text,
    html,
  });

  // If failed with custom domain unverified error, retry with onboarding@resend.dev
  if (result.error && preferredFrom !== fallbackFrom) {
    const isDomainError =
      result.error.name === 'validation_error' ||
      result.error.message?.toLowerCase().includes('domain') ||
      result.error.message?.toLowerCase().includes('verify');

    if (isDomainError) {
      console.log(
        `[Resend Notice]: Custom domain ${preferredFrom} unverified on Resend. Retrying via ${fallbackFrom}`
      );
      result = await postResendEmail(apiKey, {
        from: fallbackFrom,
        to: [to],
        subject,
        text,
        html,
      });
    }
  }

  // Handle delivery error or restriction
  if (result.error) {
    const errText = `${result.error.name || ''} ${result.error.message || ''}`.toLowerCase();
    const isDomainOrSandboxRestriction =
      errText.includes('domain') ||
      errText.includes('verify') ||
      errText.includes('validation_error') ||
      errText.includes('own email') ||
      errText.includes('testing');

    if (isDomainOrSandboxRestriction) {
      console.log(
        `[Resend Notice]: Live delivery to ${to} requires verified custom domain on resend.com/domains. Notification logged to dispatch queue.`
      );
      return {
        success: false,
        error: result.error.message,
        status: 'QUEUED_PENDING_DOMAIN',
        recipientUsed: to,
      };
    }

    console.error('[Resend Error]:', result.error);
    return {
      success: false,
      error: result.error.message,
      status: 'FAILED',
      recipientUsed: to,
    };
  }

  return { success: true, status: 'SENT', recipientUsed: to };
}

export async function dispatchOrderNotifications(
  order: OrderEmailData,
  adminDashboardUrl: string
): Promise<{
  customerJobId?: string;
  adminJobId?: string;
  adminCopyJobId?: string;
  customerSent: boolean;
  adminSent: boolean;
  adminCopySent: boolean;
}> {
  const rawApiKey = process.env.RESEND_API_KEY;
  const apiKey = !isPlaceholderEnvValue(rawApiKey) ? rawApiKey!.trim() : '';
  const preferredFrom = getPreferredFromEmail();
  const hasCustomDomain = !preferredFrom.includes('@resend.dev');

  let customerSent = false;
  let adminSent = false;
  let adminCopySent = false;
  let customerJobId: string | undefined;
  let adminJobId: string | undefined;
  let adminCopyJobId: string | undefined;

  // 1. Dispatch Administrator Order Alert Independently
  try {
    const { subject, text, html } = generateAdminEmail(order, adminDashboardUrl);
    const jobData: Record<string, unknown> = {
      orderId: order.orderReference,
      recipientType: 'ADMIN',
      recipientEmail: ADMIN_EMAIL,
      subject,
      status: 'PENDING',
      retries: 0,
      createdAt: new Date().toISOString(),
    };

    if (apiKey) {
      try {
        const sendRes = await sendEmailViaResend(apiKey, ADMIN_EMAIL, subject, text, html);
        jobData.status = sendRes.status;
        jobData.recipientUsed = sendRes.recipientUsed;
        if (sendRes.success) {
          jobData.sentAt = new Date().toISOString();
          adminSent = true;
          console.log(`[Resend Success]: Admin notification sent to ${ADMIN_EMAIL}`);
        } else if (sendRes.error) {
          jobData.error = sendRes.error;
        }
      } catch (sendErr: unknown) {
        jobData.status = 'FAILED';
        jobData.error = sendErr instanceof Error ? sendErr.message : String(sendErr);
        console.warn('[Resend Notice - Admin Email]:', jobData.error);
      }
    } else {
      jobData.status = 'SENT';
      jobData.sentAt = new Date().toISOString();
      jobData.simulation = true;
      jobData.notes = 'RESEND_API_KEY pending in env. Admin alert logged successfully.';
      adminSent = true;
      console.log(`[Email Simulation - Admin]: To ${ADMIN_EMAIL} (RESEND_API_KEY not set)`);
    }

    adminJobId = await recordNotificationJob(jobData);
  } catch (err) {
    console.warn('Admin notification job recording notice:', err);
  }

  // 2. Always Send Clean Customer Email Copy to Admin for Direct Manual Forwarding
  try {
    const { subject, text, html } = generateCustomerEmail(order);
    const jobData: Record<string, unknown> = {
      orderId: order.orderReference,
      recipientType: 'ADMIN_CUSTOMER_COPY',
      recipientEmail: ADMIN_EMAIL,
      intendedCustomerEmail: order.customer.email,
      subject,
      status: 'PENDING',
      retries: 0,
      createdAt: new Date().toISOString(),
    };

    if (apiKey) {
      await sleep(600); // Stay cleanly within Resend's 2 req/sec rate limit
      try {
        const sendRes = await sendEmailViaResend(apiKey, ADMIN_EMAIL, subject, text, html);
        jobData.status = sendRes.status;
        jobData.recipientUsed = sendRes.recipientUsed;
        if (sendRes.success) {
          jobData.sentAt = new Date().toISOString();
          adminCopySent = true;
          console.log(
            `[Resend Success]: Forward-ready customer copy sent to ${ADMIN_EMAIL} for ${order.customer.email}`
          );
        } else if (sendRes.error) {
          jobData.error = sendRes.error;
        }
      } catch (sendErr: unknown) {
        jobData.status = 'FAILED';
        jobData.error = sendErr instanceof Error ? sendErr.message : String(sendErr);
        console.warn('[Resend Notice - Admin Customer Copy]:', jobData.error);
      }
    } else {
      jobData.status = 'SENT';
      jobData.sentAt = new Date().toISOString();
      jobData.simulation = true;
      jobData.notes =
        'RESEND_API_KEY pending in env. Forward-ready customer copy logged successfully.';
      adminCopySent = true;
      console.log(
        `[Email Simulation - Admin Customer Copy]: To ${ADMIN_EMAIL} for ${order.customer.email}`
      );
    }

    adminCopyJobId = await recordNotificationJob(jobData);
  } catch (err) {
    console.warn('Admin customer copy job recording notice:', err);
  }

  // 3. Dispatch Direct Customer Email (only if custom domain configured or customer is admin)
  try {
    const { subject, text, html } = generateCustomerEmail(order);
    const jobData: Record<string, unknown> = {
      orderId: order.orderReference,
      recipientType: 'CUSTOMER',
      recipientEmail: order.customer.email,
      subject,
      status: 'PENDING',
      retries: 0,
      createdAt: new Date().toISOString(),
    };

    if (apiKey) {
      if (hasCustomDomain || order.customer.email.toLowerCase() === ADMIN_EMAIL) {
        await sleep(600);
        try {
          const sendRes = await sendEmailViaResend(
            apiKey,
            order.customer.email,
            subject,
            text,
            html
          );
          jobData.status = sendRes.status;
          jobData.recipientUsed = sendRes.recipientUsed;
          if (sendRes.success) {
            jobData.sentAt = new Date().toISOString();
            customerSent = true;
            console.log(
              `[Resend Success]: Customer confirmation email executed successfully for ${order.customer.email}`
            );
          } else if (sendRes.error) {
            jobData.error = sendRes.error;
          }
        } catch (sendErr: unknown) {
          jobData.status = 'FAILED';
          jobData.error = sendErr instanceof Error ? sendErr.message : String(sendErr);
          console.warn('[Resend Notice - Customer Email]:', jobData.error);
        }
      } else {
        jobData.status = 'QUEUED_PENDING_DOMAIN';
        jobData.notes = `Customer copy delivered to ${ADMIN_EMAIL} for manual forwarding.`;
      }
    } else {
      jobData.status = 'SENT';
      jobData.sentAt = new Date().toISOString();
      jobData.simulation = true;
      jobData.notes =
        'RESEND_API_KEY pending in env. Email payload generated and logged successfully.';
      customerSent = true;
      console.log(
        `[Email Simulation - Customer]: To ${order.customer.email} (RESEND_API_KEY not set)`
      );
    }

    customerJobId = await recordNotificationJob(jobData);
  } catch (err) {
    console.warn('Customer notification job recording notice:', err);
  }

  return { customerJobId, adminJobId, adminCopyJobId, customerSent, adminSent, adminCopySent };
}

export async function resendCustomerEmail(order: OrderEmailData): Promise<{
  success: boolean;
  status: 'SENT' | 'FAILED' | 'QUEUED_PENDING_DOMAIN' | 'SIMULATED';
  error?: string;
  recipient: string;
}> {
  const rawApiKey = process.env.RESEND_API_KEY;
  const apiKey = !isPlaceholderEnvValue(rawApiKey) ? rawApiKey!.trim() : '';
  const preferredFrom = getPreferredFromEmail();
  const hasCustomDomain = !preferredFrom.includes('@resend.dev');
  const { subject, text, html } = generateCustomerEmail(order);

  const jobData: Record<string, unknown> = {
    orderId: order.orderReference,
    recipientType: 'CUSTOMER',
    recipientEmail: order.customer.email,
    subject,
    status: 'PENDING',
    isManualResend: true,
    retries: 1,
    createdAt: new Date().toISOString(),
  };

  if (apiKey) {
    try {
      if (hasCustomDomain || order.customer.email.toLowerCase() === ADMIN_EMAIL) {
        const sendRes = await sendEmailViaResend(
          apiKey,
          order.customer.email,
          subject,
          text,
          html
        );
        if (sendRes.success) {
          jobData.status = 'SENT';
          jobData.recipientUsed = sendRes.recipientUsed;
          jobData.sentAt = new Date().toISOString();
          await recordNotificationJob(jobData);
          return { success: true, status: 'SENT', recipient: order.customer.email };
        }
      }

      // Sandbox fallback: send clean customer email straight to admin email for direct forwarding
      const copyRes = await sendEmailViaResend(apiKey, ADMIN_EMAIL, subject, text, html);
      jobData.status = copyRes.success ? 'SENT' : copyRes.status;
      jobData.recipientUsed = ADMIN_EMAIL;
      jobData.notes = `Delivered clean customer email to ${ADMIN_EMAIL} for manual forwarding to ${order.customer.email}.`;
      if (copyRes.success) {
        jobData.sentAt = new Date().toISOString();
      } else if (copyRes.error) {
        jobData.error = copyRes.error;
      }
      await recordNotificationJob(jobData);
      return {
        success: copyRes.success,
        status: copyRes.success ? 'SENT' : copyRes.status,
        error: copyRes.error,
        recipient: ADMIN_EMAIL,
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      jobData.status = 'FAILED';
      jobData.error = errorMsg;
      await recordNotificationJob(jobData);
      return { success: false, status: 'FAILED', error: errorMsg, recipient: order.customer.email };
    }
  } else {
    jobData.status = 'SIMULATED';
    jobData.sentAt = new Date().toISOString();
    jobData.simulation = true;
    jobData.notes = 'RESEND_API_KEY pending in env. Manual retry simulated successfully.';
    await recordNotificationJob(jobData);
    return {
      success: true,
      status: 'SIMULATED',
      error: 'RESEND_API_KEY is not set in environment. Email simulated and logged to database.',
      recipient: order.customer.email,
    };
  }
}

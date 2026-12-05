import crypto from 'node:crypto';

export const DEFAULT_PROJECT_ID = 'gen-lang-client-0299720065';
export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-noirscrolldriven-f315def4-d182-4618-969f-6da452cde3b7';

export function isPlaceholderEnvValue(val?: string | null): boolean {
  if (!val || typeof val !== 'string') return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower.startsWith('your_') ||
    lower.startsWith('your-') ||
    lower.startsWith('replace_with') ||
    lower.startsWith('placeholder') ||
    lower === 'changeme' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower.includes('example.com') ||
    lower.includes('your_firebase') ||
    lower.includes('your-firebase') ||
    lower.includes('your_resend') ||
    lower.includes('your-resend')
  );
}

export function isCredentialOrPermissionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('permission_denied') ||
    msg.includes('permission denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('credentials') ||
    msg.includes('default credentials') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('private_key')
  );
}

export function getConfiguredProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID;
  return !isPlaceholderEnvValue(envProjectId) ? envProjectId!.trim() : DEFAULT_PROJECT_ID;
}

export function getConfiguredDatabaseId(): string {
  const envDbId = process.env.FIRESTORE_DATABASE_ID;
  return !isPlaceholderEnvValue(envDbId)
    ? envDbId!.trim()
    : DEFAULT_FIRESTORE_DATABASE_ID;
}

export function normalizePrivateKey(rawKey: string): string {
  if (!rawKey || typeof rawKey !== 'string') return '';
  let k = rawKey.trim();

  while (
    (k.startsWith('"') && k.endsWith('"')) ||
    (k.startsWith("'") && k.endsWith("'"))
  ) {
    k = k.slice(1, -1).trim();
  }

  k = k.replace(/\\"/g, '"').replace(/\\'/g, "'");
  k = k.replace(/\\\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '');

  if (!k.includes('-----BEGIN')) {
    const cleanBase64 = k.replace(/[\s\r\n]/g, '');
    const chunked = cleanBase64.match(/.{1,64}/g)?.join('\n') || cleanBase64;
    k = `-----BEGIN PRIVATE KEY-----\n${chunked}\n-----END PRIVATE KEY-----\n`;
  } else {
    const headerMatch = k.match(/-----BEGIN (?:RSA )?PRIVATE KEY-----/);
    const footerMatch = k.match(/-----END (?:RSA )?PRIVATE KEY-----/);
    if (headerMatch && footerMatch) {
      const header = headerMatch[0];
      const footer = footerMatch[0];
      const startIdx = k.indexOf(header) + header.length;
      const endIdx = k.indexOf(footer);
      const innerBase64 = k.slice(startIdx, endIdx).replace(/[\s\r\n]/g, '');
      const chunked = innerBase64.match(/.{1,64}/g)?.join('\n') || innerBase64;
      k = `${header}\n${chunked}\n${footer}\n`;
    }
  }

  return k;
}

interface ResolvedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function resolveServiceAccountFromEnv(): ResolvedServiceAccount | null {
  const configuredProjectId = getConfiguredProjectId();

  if (!isPlaceholderEnvValue(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)) {
    try {
      let saRaw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY!.trim();
      while (
        (saRaw.startsWith('"') && saRaw.endsWith('"')) ||
        (saRaw.startsWith("'") && saRaw.endsWith("'"))
      ) {
        saRaw = saRaw.slice(1, -1).trim();
      }
      const sa = JSON.parse(saRaw) as Record<string, unknown>;
      if (sa && typeof sa.client_email === 'string' && typeof sa.private_key === 'string') {
        const privateKey = normalizePrivateKey(sa.private_key);
        crypto.createPrivateKey(privateKey);
        const saProject =
          typeof sa.project_id === 'string' && !isPlaceholderEnvValue(sa.project_id)
            ? sa.project_id.trim()
            : configuredProjectId;
        return {
          projectId: saProject,
          clientEmail: sa.client_email.trim(),
          privateKey,
        };
      }
    } catch {
      // Fall through to individual env vars
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (!isPlaceholderEnvValue(clientEmail) && !isPlaceholderEnvValue(rawPrivateKey)) {
    try {
      const privateKey = normalizePrivateKey(rawPrivateKey!);
      crypto.createPrivateKey(privateKey);
      return {
        projectId: configuredProjectId,
        clientEmail: clientEmail!.trim(),
        privateKey,
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function hasValidServiceAccountCredentials(): boolean {
  return resolveServiceAccountFromEnv() !== null;
}

let cachedAccessToken: { cacheKey: string; token: string; expiresAtMs: number } | null = null;

async function getGoogleAccessToken(sa: ResolvedServiceAccount): Promise<string> {
  const cacheKey = `${sa.projectId}:${sa.clientEmail}`;
  const nowMs = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessToken.cacheKey === cacheKey &&
    nowMs < cachedAccessToken.expiresAtMs - 60_000
  ) {
    return cachedAccessToken.token;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimB64 = Buffer.from(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  ).toString('base64url');
  const signingInput = `${headerB64}.${claimB64}`;
  const signatureB64 = crypto
    .createSign('RSA-SHA256')
    .update(signingInput, 'utf8')
    .sign(sa.privateKey, 'base64url');
  const jwt = `${signingInput}.${signatureB64}`;

  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: jwt,
  });

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(
      `Google OAuth credentials error: ${data.error_description || data.error || `HTTP ${resp.status}`}`
    );
  }

  cachedAccessToken = {
    cacheKey,
    token: data.access_token,
    expiresAtMs: nowMs + (Number(data.expires_in) || 3600) * 1000,
  };
  return cachedAccessToken.token;
}

const FIRESTORE_ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

export function generateFirestoreDocId(): string {
  const bytes = crypto.randomBytes(20);
  let id = '';
  for (let i = 0; i < 20; i++) {
    id += FIRESTORE_ID_CHARS[bytes[i] % FIRESTORE_ID_CHARS.length];
  }
  return id;
}

export type FirestoreRestValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { bytesValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

export function toFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) {
      return { doubleValue: 0 };
    }
    if (Number.isInteger(val) && Math.abs(val) <= Number.MAX_SAFE_INTEGER) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (Buffer.isBuffer(val)) {
    return { bytesValue: val.toString('base64') };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((item) => item !== undefined).map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    return {
      mapValue: {
        fields: toFirestoreFields(val as Record<string, unknown>),
      },
    };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(
  obj: Record<string, unknown>
): Record<string, FirestoreRestValue> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined) continue;
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

export function fromFirestoreValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('stringValue' in val) return val.stringValue;
  if ('bytesValue' in val) return Buffer.from(val.bytesValue, 'base64');
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values || [];
    return arr.map((item) => fromFirestoreValue(item));
  }
  if ('mapValue' in val) {
    return fromFirestoreFields(val.mapValue?.fields);
  }
  return undefined;
}

export function fromFirestoreFields(
  fields?: Record<string, FirestoreRestValue>
): Record<string, any> {
  const out: Record<string, any> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

function extractDocId(fullName?: string): string {
  if (!fullName) return '';
  const idx = fullName.lastIndexOf('/');
  return idx >= 0 ? fullName.slice(idx + 1) : fullName;
}

async function firestoreRequest(
  sa: ResolvedServiceAccount | null,
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  if (!sa) {
    throw new Error('Could not load the default credentials for Firestore.');
  }
  const token = await getGoogleAccessToken(sa);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(url, { ...init, headers });
}

async function parseFirestoreError(resp: Response): Promise<string> {
  try {
    const json = (await resp.json()) as {
      error?: { message?: string; status?: string };
    };
    const status = json?.error?.status || `HTTP_${resp.status}`;
    const message = json?.error?.message || resp.statusText;
    return `${status}: ${message}`;
  } catch {
    return `HTTP ${resp.status} ${resp.statusText}`;
  }
}

export interface FirestoreDocSnapshot {
  exists: boolean;
  id: string;
  data: () => Record<string, any> | undefined;
}

export interface FirestoreQuerySnapshot {
  empty: boolean;
  docs: FirestoreDocSnapshot[];
  forEach: (cb: (doc: FirestoreDocSnapshot) => void) => void;
}

class RestDocumentRef {
  readonly id: string;
  readonly collectionName: string;
  private readonly db: RestFirestoreDb;

  constructor(db: RestFirestoreDb, collectionName: string, id: string) {
    this.db = db;
    this.collectionName = collectionName;
    this.id = id;
  }

  get resourceName(): string {
    return `${this.db.documentsResourceRoot}/${this.collectionName}/${this.id}`;
  }

  get endpointUrl(): string {
    return `${this.db.documentsHttpBase}/${encodeURIComponent(this.collectionName)}/${encodeURIComponent(this.id)}`;
  }

  async get(transaction?: string): Promise<FirestoreDocSnapshot> {
    const sa = resolveServiceAccountFromEnv();
    const url = transaction
      ? `${this.endpointUrl}?transaction=${encodeURIComponent(transaction)}`
      : this.endpointUrl;
    const resp = await firestoreRequest(sa, url, { method: 'GET' });
    if (resp.status === 404) {
      return { exists: false, id: this.id, data: () => undefined };
    }
    if (!resp.ok) {
      throw new Error(await parseFirestoreError(resp));
    }
    const json = (await resp.json()) as {
      name?: string;
      fields?: Record<string, FirestoreRestValue>;
    };
    const decoded = fromFirestoreFields(json.fields);
    return {
      exists: true,
      id: extractDocId(json.name) || this.id,
      data: () => ({ ...decoded }),
    };
  }

  async set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<void> {
    const sa = resolveServiceAccountFromEnv();
    const fields = toFirestoreFields(data);
    const params = new URLSearchParams();
    if (options?.merge) {
      for (const key of Object.keys(fields)) {
        params.append('updateMask.fieldPaths', key);
      }
      if (Object.keys(fields).length === 0) return;
    }
    const qs = params.toString();
    const url = qs ? `${this.endpointUrl}?${qs}` : this.endpointUrl;
    const resp = await firestoreRequest(sa, url, {
      method: 'PATCH',
      body: JSON.stringify({ fields }),
    });
    if (!resp.ok) {
      throw new Error(await parseFirestoreError(resp));
    }
  }

  async update(patch: Record<string, unknown>): Promise<void> {
    const sa = resolveServiceAccountFromEnv();
    const fields = toFirestoreFields(patch);
    const keys = Object.keys(fields);
    if (keys.length === 0) return;
    const params = new URLSearchParams();
    params.set('currentDocument.exists', 'true');
    for (const key of keys) {
      params.append('updateMask.fieldPaths', key);
    }
    const resp = await firestoreRequest(sa, `${this.endpointUrl}?${params.toString()}`, {
      method: 'PATCH',
      body: JSON.stringify({ fields }),
    });
    if (!resp.ok) {
      throw new Error(await parseFirestoreError(resp));
    }
  }
}

type WhereFilter = { field: string; op: string; value: unknown };
type OrderByClause = { field: string; direction: 'asc' | 'desc' };

class RestQueryRef {
  protected readonly db: RestFirestoreDb;
  protected readonly collectionName: string;
  protected readonly wheres: WhereFilter[];
  protected readonly orders: OrderByClause[];
  protected readonly limitVal?: number;

  constructor(
    db: RestFirestoreDb,
    collectionName: string,
    wheres: WhereFilter[] = [],
    orders: OrderByClause[] = [],
    limitVal?: number
  ) {
    this.db = db;
    this.collectionName = collectionName;
    this.wheres = wheres;
    this.orders = orders;
    this.limitVal = limitVal;
  }

  where(field: string, op: string, value: unknown): RestQueryRef {
    return new RestQueryRef(
      this.db,
      this.collectionName,
      [...this.wheres, { field, op, value }],
      this.orders,
      this.limitVal
    );
  }

  orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): RestQueryRef {
    return new RestQueryRef(
      this.db,
      this.collectionName,
      this.wheres,
      [...this.orders, { field, direction }],
      this.limitVal
    );
  }

  limit(n: number): RestQueryRef {
    return new RestQueryRef(this.db, this.collectionName, this.wheres, this.orders, n);
  }

  async get(): Promise<FirestoreQuerySnapshot> {
    const sa = resolveServiceAccountFromEnv();

    // Fast path: plain collection listing without filters/orderBy/limit
    if (this.wheres.length === 0 && this.orders.length === 0 && this.limitVal === undefined) {
      const docs: FirestoreDocSnapshot[] = [];
      let pageToken = '';
      do {
        const qs = new URLSearchParams({ pageSize: '300' });
        if (pageToken) qs.set('pageToken', pageToken);
        const url = `${this.db.documentsHttpBase}/${encodeURIComponent(this.collectionName)}?${qs.toString()}`;
        const resp = await firestoreRequest(sa, url, { method: 'GET' });
        if (resp.status === 404) {
          break;
        }
        if (!resp.ok) {
          throw new Error(await parseFirestoreError(resp));
        }
        const json = (await resp.json()) as {
          documents?: Array<{ name?: string; fields?: Record<string, FirestoreRestValue> }>;
          nextPageToken?: string;
        };
        for (const doc of json.documents || []) {
          const id = extractDocId(doc.name);
          const decoded = fromFirestoreFields(doc.fields);
          docs.push({
            exists: true,
            id,
            data: () => ({ ...decoded }),
          });
        }
        pageToken = json.nextPageToken || '';
      } while (pageToken);

      return {
        empty: docs.length === 0,
        docs,
        forEach(cb) {
          docs.forEach(cb);
        },
      };
    }

    const opMap: Record<string, string> = {
      '==': 'EQUAL',
      '!=': 'NOT_EQUAL',
      '<': 'LESS_THAN',
      '<=': 'LESS_THAN_OR_EQUAL',
      '>': 'GREATER_THAN',
      '>=': 'GREATER_THAN_OR_EQUAL',
      'array-contains': 'ARRAY_CONTAINS',
    };

    const structuredQuery: Record<string, unknown> = {
      from: [{ collectionId: this.collectionName }],
    };

    if (this.wheres.length === 1) {
      const w = this.wheres[0];
      structuredQuery.where = {
        fieldFilter: {
          field: { fieldPath: w.field },
          op: opMap[w.op] || 'EQUAL',
          value: toFirestoreValue(w.value),
        },
      };
    } else if (this.wheres.length > 1) {
      structuredQuery.where = {
        compositeFilter: {
          op: 'AND',
          filters: this.wheres.map((w) => ({
            fieldFilter: {
              field: { fieldPath: w.field },
              op: opMap[w.op] || 'EQUAL',
              value: toFirestoreValue(w.value),
            },
          })),
        },
      };
    }

    if (this.orders.length > 0) {
      structuredQuery.orderBy = this.orders.map((o) => ({
        field: { fieldPath: o.field },
        direction: o.direction === 'desc' ? 'DESCENDING' : 'ASCENDING',
      }));
    }

    if (typeof this.limitVal === 'number' && this.limitVal > 0) {
      structuredQuery.limit = this.limitVal;
    }

    const resp = await firestoreRequest(sa, `${this.db.documentsHttpBase}:runQuery`, {
      method: 'POST',
      body: JSON.stringify({ structuredQuery }),
    });
    if (!resp.ok) {
      throw new Error(await parseFirestoreError(resp));
    }

    const rows = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
    }>;

    const docs: FirestoreDocSnapshot[] = [];
    for (const row of rows || []) {
      if (!row?.document) continue;
      const id = extractDocId(row.document.name);
      const decoded = fromFirestoreFields(row.document.fields);
      docs.push({
        exists: true,
        id,
        data: () => ({ ...decoded }),
      });
    }

    return {
      empty: docs.length === 0,
      docs,
      forEach(cb) {
        docs.forEach(cb);
      },
    };
  }
}

class RestCollectionRef extends RestQueryRef {
  doc(docId?: string): RestDocumentRef {
    const resolvedId = docId && docId.trim() ? docId.trim() : generateFirestoreDocId();
    return new RestDocumentRef(this.db, this.collectionName, resolvedId);
  }
}

interface FirestoreTransactionWrite {
  update: {
    name: string;
    fields: Record<string, FirestoreRestValue>;
  };
  updateMask?: {
    fieldPaths: string[];
  };
  currentDocument?: {
    exists: boolean;
  };
}

class RestTransaction {
  private readonly transactionId: string;
  private readonly writes: FirestoreTransactionWrite[] = [];

  constructor(transactionId: string) {
    this.transactionId = transactionId;
  }

  get(docRef: RestDocumentRef): Promise<FirestoreDocSnapshot> {
    return docRef.get(this.transactionId);
  }

  set(
    docRef: RestDocumentRef,
    data: Record<string, unknown>,
    options?: { merge?: boolean }
  ): RestTransaction {
    const fields = toFirestoreFields(data);
    if (options?.merge) {
      const fieldPaths = Object.keys(fields);
      if (fieldPaths.length > 0) {
        this.writes.push({
          update: {
            name: docRef.resourceName,
            fields,
          },
          updateMask: { fieldPaths },
        });
      }
    } else {
      this.writes.push({
        update: {
          name: docRef.resourceName,
          fields,
        },
      });
    }
    return this;
  }

  update(docRef: RestDocumentRef, patch: Record<string, unknown>): RestTransaction {
    const fields = toFirestoreFields(patch);
    const fieldPaths = Object.keys(fields);
    if (fieldPaths.length === 0) return this;
    this.writes.push({
      update: {
        name: docRef.resourceName,
        fields,
      },
      updateMask: { fieldPaths },
      currentDocument: { exists: true },
    });
    return this;
  }

  getQueuedWrites(): FirestoreTransactionWrite[] {
    return this.writes;
  }
}

export class RestFirestoreDb {
  readonly projectId: string;
  readonly databaseId: string;

  constructor(projectId: string, databaseId: string) {
    this.projectId = projectId;
    this.databaseId = databaseId || '(default)';
  }

  get documentsResourceRoot(): string {
    return `projects/${this.projectId}/databases/${this.databaseId}/documents`;
  }

  get documentsHttpBase(): string {
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      this.projectId
    )}/databases/${encodeURIComponent(this.databaseId)}/documents`;
  }

  settings(_opts: Record<string, unknown>): void {
    // REST encoder already omits undefined properties
  }

  collection(name: string): RestCollectionRef {
    return new RestCollectionRef(this, name);
  }

  async runTransaction<T>(fn: (transaction: RestTransaction) => Promise<T>): Promise<T> {
    const sa = resolveServiceAccountFromEnv();
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const beginResp = await firestoreRequest(sa, `${this.documentsHttpBase}:beginTransaction`, {
        method: 'POST',
        body: JSON.stringify({ options: { readWrite: {} } }),
      });
      if (!beginResp.ok) {
        throw new Error(await parseFirestoreError(beginResp));
      }
      const { transaction } = (await beginResp.json()) as { transaction?: string };
      if (!transaction) {
        throw new Error('Firestore beginTransaction returned no transaction token.');
      }

      const tx = new RestTransaction(transaction);
      try {
        const result = await fn(tx);
        const writes = tx.getQueuedWrites();
        const commitResp = await firestoreRequest(sa, `${this.documentsHttpBase}:commit`, {
          method: 'POST',
          body: JSON.stringify({ transaction, writes }),
        });

        if (commitResp.status === 409 && attempt < maxAttempts) {
          continue;
        }
        if (!commitResp.ok) {
          throw new Error(await parseFirestoreError(commitResp));
        }
        return result;
      } catch (err) {
        // Best-effort rollback on error
        firestoreRequest(sa, `${this.documentsHttpBase}:rollback`, {
          method: 'POST',
          body: JSON.stringify({ transaction }),
        }).catch(() => {});
        throw err;
      }
    }

    throw new Error('Firestore transaction aborted after maximum retries.');
  }
}

export function getAdminApp(): { projectId: string; databaseId: string } {
  const sa = resolveServiceAccountFromEnv();
  return {
    projectId: sa?.projectId || getConfiguredProjectId(),
    databaseId: getConfiguredDatabaseId(),
  };
}

let cachedDb: RestFirestoreDb | null = null;
let cachedDbKey = '';

export function getAdminDb(): RestFirestoreDb {
  const app = getAdminApp();
  const key = `${app.projectId}:${app.databaseId}`;
  if (cachedDb && cachedDbKey === key) {
    return cachedDb;
  }
  cachedDb = new RestFirestoreDb(app.projectId, app.databaseId);
  cachedDbKey = key;
  return cachedDb;
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const nowMs = Date.now();
  if (cachedGoogleCerts && nowMs < cachedGoogleCerts.expiresAtMs) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Google public certificates for token verification.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedGoogleCerts = {
    certs,
    expiresAtMs: nowMs + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

export function getAdminAuth(): {
  verifyIdToken: (idToken: string) => Promise<{
    uid: string;
    email?: string;
    admin?: boolean;
    role?: string;
  }>;
} {
  return {
    async verifyIdToken(idToken: string) {
      const parts = (idToken || '').split('.');
      if (parts.length !== 3) {
        throw new Error('Malformed Firebase ID token.');
      }
      const [headerB64, payloadB64, sigB64] = parts;
      const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        aud?: string;
        iss?: string;
        sub?: string;
        exp?: number;
        iat?: number;
        email?: string;
        admin?: boolean;
        role?: string;
      };

      const projectId = getAdminApp().projectId;
      const nowSec = Math.floor(Date.now() / 1000);

      if (header.alg !== 'RS256' || !header.kid) {
        throw new Error('Invalid token algorithm or missing key id.');
      }
      if (!payload.sub || payload.aud !== projectId) {
        throw new Error('Firebase ID token audience mismatch.');
      }
      if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
        throw new Error('Firebase ID token issuer mismatch.');
      }
      if (!payload.exp || payload.exp <= nowSec) {
        throw new Error('Firebase ID token has expired.');
      }

      const certs = await fetchGooglePublicCerts();
      const pem = certs[header.kid];
      if (!pem) {
        throw new Error('Firebase ID token signing certificate not found.');
      }

      const verified = crypto
        .createVerify('RSA-SHA256')
        .update(`${headerB64}.${payloadB64}`, 'utf8')
        .verify(pem, Buffer.from(sigB64, 'base64url'));

      if (!verified) {
        throw new Error('Firebase ID token signature invalid.');
      }

      return {
        uid: payload.sub,
        email: payload.email,
        admin: payload.admin,
        role: payload.role,
      };
    },
  };
}

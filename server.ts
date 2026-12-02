import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import http from 'http';
import path from 'path';
import * as webpush from 'web-push';
import { z } from 'zod';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, '.data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const VAULT_FILE = path.resolve(DATA_DIR, 'vault.enc.json');
const VAULT_KEY_FILE = path.resolve(DATA_DIR, '.vault.key');
const STAFF_FILE = path.resolve(DATA_DIR, 'staff-whitelist.json');
const PRIMARY_ADMIN_FILE = path.resolve(DATA_DIR, 'primary-admin.json');
const MODERATORS_FILE = path.resolve(DATA_DIR, 'moderators.enc.json');
const CUSTOMERS_AUTH_FILE = path.resolve(DATA_DIR, 'customer-accounts.enc.json');
const WEBHOOK_LOG_FILE = path.resolve(DATA_DIR, 'steadfast-webhooks.json');
const CONSIGNMENT_LOCK_FILE = path.resolve(DATA_DIR, 'consignment-locks.json');
const PUSH_SUBS_FILE = path.resolve(DATA_DIR, 'push-subscriptions.enc.json');
const PUSH_LOGS_FILE = path.resolve(DATA_DIR, 'push-logs.json');

const BOOTSTRAP_SUPER_ADMIN = 'info.almakkahfabric@gmail.com';
const STEADFAST_BASE_URL = 'https://portal.packzy.com/api/v1';
const SESSION_SIGNING_KEY = process.env.SESSION_SIGNING_KEY || crypto.randomBytes(32).toString('hex');

// Ensure private server directories exist
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
fs.mkdirSync(UPLOADS_DIR, { recursive: true, mode: 0o755 });

// Read Firebase projectId for ID token verification (no IAM required)
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

interface ServerSecretsVault {
  steadfastApiKey?: string;
  steadfastSecretKey?: string;
  steadfastWebhookToken?: string;
  steadfastEnabled?: boolean;
  smsApiUrl?: string;
  smsApiKey?: string;
  smsSenderId?: string;
  whatsappCloudToken?: string;
  whatsappPhoneNumberId?: string;
  emailWebhookUrl?: string;
  bkashAppKey?: string;
  bkashAppSecret?: string;
  bkashUsername?: string;
  bkashPassword?: string;
  bkashBaseUrl?: string;
  nagadMerchantId?: string;
  nagadPrivateKey?: string;
  vapidPublicKey?: string;
  vapidPrivateKey?: string;
}

interface StoredPushSubscription {
  id: string;
  deviceId: string;
  subscription: {
    endpoint: string;
    expirationTime?: number | null;
    keys: {
      p256dh: string;
      auth: string;
    };
  };
  platform: 'mobile' | 'desktop';
  userAgent: string;
  phone?: string;
  email?: string;
  orderNumbers: string[];
  isAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

interface PushDeliveryLog {
  id: string;
  category: 'offer' | 'order' | 'product' | 'store' | 'broadcast' | 'courier';
  title: string;
  body: string;
  url: string;
  audience: 'all' | 'order_customer' | 'admins';
  targetCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
}

type StaffRole = 'super_admin' | 'manager' | 'moderator' | 'order_manager' | 'inventory_manager';

interface StaffEntry {
  email: string;
  role: StaffRole;
  isActive: boolean;
}

interface StoredModeratorRecord {
  moderatorId: string;
  displayName: string;
  role: StaffRole;
  linkedEmail?: string;
  passwordHash: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
}

interface StoredCustomerAccount {
  id: string;
  phone: string;
  name: string;
  division: string;
  district: string;
  upazila: string;
  area: string;
  postcode?: string;
  addressDetails: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface WebhookEventRecord {
  id: string;
  consignmentId: string;
  invoice: string;
  status: string;
  trackingMessage: string;
  receivedAt: string;
  applied: boolean;
}

function getVaultMasterKey(): Buffer {
  const envKey = process.env.INTEGRATIONS_SECRET_KEY;
  if (envKey && envKey.trim().length >= 16) {
    return crypto.scryptSync(envKey.trim(), 'noormahal-vault-salt', 32);
  }
  if (fs.existsSync(VAULT_KEY_FILE)) {
    const hex = fs.readFileSync(VAULT_KEY_FILE, 'utf8').trim();
    if (hex.length === 64) {
      return Buffer.from(hex, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(VAULT_KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

function readSecretsVault(): ServerSecretsVault {
  let stored: ServerSecretsVault = {};
  try {
    if (fs.existsSync(VAULT_FILE)) {
      const payload = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8'));
      const key = getVaultMasterKey();
      const iv = Buffer.from(payload.iv, 'hex');
      const tag = Buffer.from(payload.tag, 'hex');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(payload.data, 'hex')),
        decipher.final(),
      ]);
      stored = JSON.parse(decrypted.toString('utf8')) as ServerSecretsVault;
    }
  } catch (err) {
    console.error('Vault decryption error:', err);
  }

  return {
    steadfastApiKey: process.env.STEADFAST_API_KEY || stored.steadfastApiKey || '',
    steadfastSecretKey: process.env.STEADFAST_SECRET_KEY || stored.steadfastSecretKey || '',
    steadfastWebhookToken: process.env.STEADFAST_WEBHOOK_TOKEN || stored.steadfastWebhookToken || '',
    steadfastEnabled: stored.steadfastEnabled ?? Boolean(process.env.STEADFAST_API_KEY || stored.steadfastApiKey),
    smsApiUrl: process.env.SMS_API_URL || stored.smsApiUrl || '',
    smsApiKey: process.env.SMS_API_KEY || stored.smsApiKey || '',
    smsSenderId: process.env.SMS_SENDER_ID || stored.smsSenderId || '',
    whatsappCloudToken: process.env.WHATSAPP_CLOUD_TOKEN || stored.whatsappCloudToken || '',
    whatsappPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || stored.whatsappPhoneNumberId || '',
    emailWebhookUrl: process.env.EMAIL_WEBHOOK_URL || stored.emailWebhookUrl || '',
    bkashAppKey: process.env.BKASH_APP_KEY || stored.bkashAppKey || '',
    bkashAppSecret: process.env.BKASH_APP_SECRET || stored.bkashAppSecret || '',
    bkashUsername: process.env.BKASH_USERNAME || stored.bkashUsername || '',
    bkashPassword: process.env.BKASH_PASSWORD || stored.bkashPassword || '',
    bkashBaseUrl: stored.bkashBaseUrl || 'https://tokenized.sandbox.bka.sh/v1.2.0-beta',
    nagadMerchantId: process.env.NAGAD_MERCHANT_ID || stored.nagadMerchantId || '',
    nagadPrivateKey: process.env.NAGAD_PRIVATE_KEY || stored.nagadPrivateKey || '',
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || stored.vapidPublicKey || '',
    vapidPrivateKey: process.env.VAPID_PRIVATE_KEY || stored.vapidPrivateKey || '',
  };
}

function writeSecretsVault(next: ServerSecretsVault): void {
  const key = getVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(next), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(
    VAULT_FILE,
    JSON.stringify({
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      data: encrypted.toString('hex'),
    }),
    { mode: 0o600 }
  );
}

function readEncryptedJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const key = getVaultMasterKey();
    const iv = Buffer.from(payload.iv, 'hex');
    const tag = Buffer.from(payload.tag, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(payload.data, 'hex')),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString('utf8')) as T;
  } catch (err) {
    console.error(`Decryption error (${path.basename(filePath)}):`, err);
    return fallback;
  }
}

function writeEncryptedJson<T>(filePath: string, value: T): void {
  const key = getVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(
    filePath,
    JSON.stringify({
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      data: encrypted.toString('hex'),
    }),
    { mode: 0o600 }
  );
}

function hashPassword(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

interface SignedSessionPayload {
  kind: 'moderator' | 'customer';
  sub: string;
  role?: StaffRole;
  email?: string;
  exp: number;
}

function signSessionToken(payload: Omit<SignedSessionPayload, 'exp'>, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const full: SignedSessionPayload = { ...payload, exp: Date.now() + ttlMs };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  return `${payload.kind === 'moderator' ? 'mod_' : 'cust_'}${body}.${sig}`;
}

function verifySessionToken(token: string, expectedKind: 'moderator' | 'customer'): SignedSessionPayload | null {
  const prefix = expectedKind === 'moderator' ? 'mod_' : 'cust_';
  if (!token.startsWith(prefix)) return null;
  const raw = token.slice(prefix.length);
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  const body = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (parsed.kind !== expectedKind || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getPrimaryAdminEmail(): string {
  try {
    if (fs.existsSync(PRIMARY_ADMIN_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PRIMARY_ADMIN_FILE, 'utf8')) as { primaryEmail?: string };
      if (parsed.primaryEmail && parsed.primaryEmail.includes('@')) {
        return parsed.primaryEmail.toLowerCase();
      }
    }
  } catch {
    // ignore
  }
  return BOOTSTRAP_SUPER_ADMIN;
}

function setPrimaryAdminEmail(email: string): void {
  fs.writeFileSync(
    PRIMARY_ADMIN_FILE,
    JSON.stringify({ primaryEmail: email.toLowerCase(), updatedAt: new Date().toISOString() }, null, 2),
    { mode: 0o600 }
  );
}

function readModerators(): StoredModeratorRecord[] {
  return readEncryptedJson<StoredModeratorRecord[]>(MODERATORS_FILE, []);
}

function writeModerators(records: StoredModeratorRecord[]): void {
  writeEncryptedJson(MODERATORS_FILE, records);
}

function readCustomerAccounts(): StoredCustomerAccount[] {
  return readEncryptedJson<StoredCustomerAccount[]>(CUSTOMERS_AUTH_FILE, []);
}

function writeCustomerAccounts(records: StoredCustomerAccount[]): void {
  writeEncryptedJson(CUSTOMERS_AUTH_FILE, records);
}

function sanitizeCustomerOut(c: StoredCustomerAccount) {
  return {
    id: c.id,
    authMode: 'phone' as const,
    phone: c.phone,
    name: c.name,
    division: c.division,
    district: c.district,
    upazila: c.upazila,
    area: c.area,
    postcode: c.postcode || '',
    addressDetails: c.addressDetails,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function readStaffWhitelist(): StaffEntry[] {
  try {
    if (fs.existsSync(STAFF_FILE)) {
      return JSON.parse(fs.readFileSync(STAFF_FILE, 'utf8')) as StaffEntry[];
    }
  } catch {
    // ignore corrupt staff file
  }
  return [{ email: getPrimaryAdminEmail(), role: 'super_admin', isActive: true }];
}

function writeStaffWhitelist(entries: StaffEntry[]): void {
  const primary = getPrimaryAdminEmail();
  const hasSuper = entries.some((e) => e.email.toLowerCase() === primary);
  const sanitized = hasSuper
    ? entries
    : [{ email: primary, role: 'super_admin' as const, isActive: true }, ...entries];
  fs.writeFileSync(STAFF_FILE, JSON.stringify(sanitized, null, 2), { mode: 0o600 });
}

function readWebhookEvents(): WebhookEventRecord[] {
  try {
    if (fs.existsSync(WEBHOOK_LOG_FILE)) {
      return JSON.parse(fs.readFileSync(WEBHOOK_LOG_FILE, 'utf8')) as WebhookEventRecord[];
    }
  } catch {
    // ignore
  }
  return [];
}

function writeWebhookEvents(events: WebhookEventRecord[]): void {
  fs.writeFileSync(WEBHOOK_LOG_FILE, JSON.stringify(events.slice(0, 200), null, 2), { mode: 0o600 });
}

function readConsignmentLocks(): Record<string, { consignmentId: string; trackingCode: string; createdAt: string }> {
  try {
    if (fs.existsSync(CONSIGNMENT_LOCK_FILE)) {
      return JSON.parse(fs.readFileSync(CONSIGNMENT_LOCK_FILE, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function writeConsignmentLocks(locks: Record<string, { consignmentId: string; trackingCode: string; createdAt: string }>): void {
  fs.writeFileSync(CONSIGNMENT_LOCK_FILE, JSON.stringify(locks, null, 2), { mode: 0o600 });
}

function getOrCreateVapidKeys(): { publicKey: string; privateKey: string } {
  const vault = readSecretsVault();
  if (vault.vapidPublicKey && vault.vapidPrivateKey) {
    return { publicKey: vault.vapidPublicKey, privateKey: vault.vapidPrivateKey };
  }
  const keys = webpush.generateVAPIDKeys();
  writeSecretsVault({
    ...vault,
    vapidPublicKey: keys.publicKey,
    vapidPrivateKey: keys.privateKey,
  });
  return keys;
}

function readPushSubscriptions(): StoredPushSubscription[] {
  return readEncryptedJson<StoredPushSubscription[]>(PUSH_SUBS_FILE, []);
}

function writePushSubscriptions(records: StoredPushSubscription[]): void {
  writeEncryptedJson(PUSH_SUBS_FILE, records);
}

function readPushLogs(): PushDeliveryLog[] {
  try {
    if (fs.existsSync(PUSH_LOGS_FILE)) {
      return JSON.parse(fs.readFileSync(PUSH_LOGS_FILE, 'utf8')) as PushDeliveryLog[];
    }
  } catch {
    // ignore
  }
  return [];
}

function appendPushLog(entry: PushDeliveryLog): void {
  const logs = readPushLogs();
  logs.unshift(entry);
  fs.writeFileSync(PUSH_LOGS_FILE, JSON.stringify(logs.slice(0, 150), null, 2), { mode: 0o600 });
}

function normalizePhoneDigits(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^0-9]/g, '');
  if (digits.startsWith('8801') && digits.length === 13) return `+${digits}`;
  if (digits.startsWith('01') && digits.length === 11) return `+88${digits}`;
  return digits;
}

async function safeReadUpstreamJson(response: Response): Promise<{
  okJson: boolean;
  data: Record<string, unknown>;
  rawText: string;
}> {
  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    return { okJson: false, data: {}, rawText: '' };
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { okJson: false, data: {}, rawText: '' };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object') {
      return { okJson: true, data: parsed as Record<string, unknown>, rawText };
    }
    return { okJson: false, data: {}, rawText };
  } catch {
    return { okJson: false, data: {}, rawText };
  }
}

async function dispatchWebPushBatch(params: {
  targets: StoredPushSubscription[];
  payload: {
    title: string;
    body: string;
    url?: string;
    image?: string;
    tag?: string;
    requireInteraction?: boolean;
  };
  category: PushDeliveryLog['category'];
  audience: PushDeliveryLog['audience'];
}): Promise<{ targetCount: number; sentCount: number; failedCount: number }> {
  const { targets, payload, category, audience } = params;
  if (targets.length === 0) {
    appendPushLog({
      id: crypto.randomUUID(),
      category,
      title: payload.title,
      body: payload.body,
      url: payload.url || '/',
      audience,
      targetCount: 0,
      sentCount: 0,
      failedCount: 0,
      createdAt: new Date().toISOString(),
    });
    return { targetCount: 0, sentCount: 0, failedCount: 0 };
  }

  const vapid = getOrCreateVapidKeys();
  const subject = `mailto:${getPrimaryAdminEmail()}`;
  const serialized = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    ...(payload.image ? { image: payload.image } : {}),
    url: payload.url || '/',
    tag: payload.tag || `makkah-${category}-${Date.now()}`,
    requireInteraction: Boolean(payload.requireInteraction),
  });

  let sentCount = 0;
  let failedCount = 0;
  const expiredIds = new Set<string>();

  await Promise.all(
    targets.map(async (target) => {
      try {
        await webpush.sendNotification(target.subscription, serialized, {
          vapidDetails: {
            subject,
            publicKey: vapid.publicKey,
            privateKey: vapid.privateKey,
          },
          TTL: 60 * 60 * 24,
        });
        sentCount += 1;
      } catch (err: unknown) {
        failedCount += 1;
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.add(target.id);
        }
      }
    })
  );

  if (expiredIds.size > 0) {
    const remaining = readPushSubscriptions().filter((s) => !expiredIds.has(s.id));
    writePushSubscriptions(remaining);
  }

  appendPushLog({
    id: crypto.randomUUID(),
    category,
    title: payload.title,
    body: payload.body,
    url: payload.url || '/',
    audience,
    targetCount: targets.length,
    sentCount,
    failedCount,
    createdAt: new Date().toISOString(),
  });

  return { targetCount: targets.length, sentCount, failedCount };
}

function maskSecret(val?: string): string {
  if (!val || val.length < 4) return '';
  return `••••${val.slice(-4)}`;
}

interface AuthedAdminRequest extends express.Request {
  adminUser?: {
    uid: string;
    email: string;
    role: StaffRole;
    isModeratorIdSession?: boolean;
  };
}

interface AuthedCustomerRequest extends express.Request {
  customerAccount?: StoredCustomerAccount;
}

async function requireAdmin(
  req: AuthedAdminRequest,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Bearer authentication token.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }

  // Support Moderator ID Bearer Session tokens
  if (token.startsWith('mod_')) {
    const modSession = verifySessionToken(token, 'moderator');
    if (!modSession) {
      res.status(401).json({ error: 'Invalid or expired moderator session.' });
      return;
    }
    const modRecord = readModerators().find(
      (m) => m.moderatorId.toLowerCase() === modSession.sub.toLowerCase() && m.isActive
    );
    if (!modRecord) {
      res.status(403).json({ error: 'Moderator ID is inactive or removed.' });
      return;
    }
    req.adminUser = {
      uid: `mod:${modRecord.moderatorId}`,
      email: modRecord.linkedEmail || `${modRecord.moderatorId.toLowerCase()}@staff.makkahfabric`,
      role: modRecord.role,
      isModeratorIdSession: true,
    };
    next();
    return;
  }

  if (!adminApp) {
    res.status(503).json({ error: 'Firebase project is not configured on the server.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    if (!email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Verified Google email is required.' });
      return;
    }

    if (email === getPrimaryAdminEmail()) {
      req.adminUser = { uid: decoded.uid, email, role: 'super_admin' };
      next();
      return;
    }

    const staff = readStaffWhitelist();
    const matched = staff.find((s) => s.email.toLowerCase() === email && s.isActive);
    if (!matched) {
      const linkedMod = readModerators().find(
        (m) => m.isActive && m.linkedEmail && m.linkedEmail.toLowerCase() === email
      );
      if (linkedMod) {
        req.adminUser = { uid: decoded.uid, email, role: linkedMod.role };
        next();
        return;
      }
      res.status(403).json({ error: 'Your Google account is not authorized for admin access.' });
      return;
    }

    req.adminUser = { uid: decoded.uid, email, role: matched.role };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function requireCustomerSession(
  req: AuthedCustomerRequest,
  res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'লগইন টোকেন পাওয়া যায়নি।' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token, 'customer');
  if (!payload) {
    res.status(401).json({ error: 'সেশনের মেয়াদ শেষ হয়েছে। আবার লগইন করুন।' });
    return;
  }
  const customer = readCustomerAccounts().find((c) => c.id === payload.sub);
  if (!customer) {
    res.status(401).json({ error: 'অ্যাকাউন্ট খুঁজে পাওয়া যায়নি।' });
    return;
  }
  req.customerAccount = customer;
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers + strict allowlisted CORS for split frontend hosting (e.g. Netlify + backend)
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const reqOrigin = String(req.headers.origin || '').replace(/\/+$/, '');
    if (reqOrigin && allowedOrigins.has(reqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
    },
  });
  app.use('/api/', apiLimiter);

  // Serve uploaded product images safely
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  // SEO: robots.txt & sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
    const staticUrls = ['/', '/track', '/checkout'];
    const now = new Date().toISOString();
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${staticUrls
      .map(
        (u) =>
          `  <url>\n    <loc>${baseUrl}${u}</loc>\n    <lastmod>${now}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${u === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
      )
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে ১৫ মিনিট পর আবার চেষ্টা করুন।',
      });
    },
  });

  // Normalize Bangladesh mobile to +8801XXXXXXXXX
  function normalizeBdPhoneServer(phone: string): string {
    const digits = phone.replace(/[^0-9]/g, '');
    if (digits.startsWith('8801') && digits.length === 13) return `+${digits}`;
    if (digits.startsWith('01') && digits.length === 11) return `+88${digits}`;
    return phone.trim();
  }

  // Optional Customer Phone + Name + Address Account Registration
  const customerRegisterSchema = z.object({
    name: z.string().min(2).max(120),
    phone: z.string().regex(/^(\+?880|0)1[3-9][0-9]{8}$/, 'সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন'),
    division: z.string().min(2).max(80),
    district: z.string().min(2).max(80),
    upazila: z.string().max(80).optional().default(''),
    area: z.string().max(120).optional().default(''),
    postcode: z.string().max(20).optional().default(''),
    addressDetails: z.string().min(4).max(400),
    password: z.string().min(4).max(64),
  });

  app.post('/api/customer/register', authLimiter, (req, res) => {
    const parsed = customerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'অনুগ্রহ করে সঠিক নাম, মোবাইল নম্বর, ঠিকানা এবং কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড দিন।' });
      return;
    }
    const normalizedPhone = normalizeBdPhoneServer(parsed.data.phone);
    const accounts = readCustomerAccounts();
    if (accounts.some((a) => a.phone === normalizedPhone)) {
      res.status(409).json({ error: 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে লগইন করুন।' });
      return;
    }
    const now = new Date().toISOString();
    const created: StoredCustomerAccount = {
      id: `cust_${crypto.randomBytes(8).toString('hex')}`,
      phone: normalizedPhone,
      name: parsed.data.name.trim(),
      division: parsed.data.division.trim(),
      district: parsed.data.district.trim(),
      upazila: parsed.data.upazila.trim(),
      area: parsed.data.area.trim(),
      postcode: parsed.data.postcode.trim(),
      addressDetails: parsed.data.addressDetails.trim(),
      passwordHash: hashPassword(parsed.data.password),
      createdAt: now,
      updatedAt: now,
    };
    accounts.push(created);
    writeCustomerAccounts(accounts);
    const token = signSessionToken({ kind: 'customer', sub: created.id });
    res.json({ token, profile: sanitizeCustomerOut(created) });
  });

  const customerLoginSchema = z.object({
    phone: z.string().regex(/^(\+?880|0)1[3-9][0-9]{8}$/),
    password: z.string().min(4).max(64),
  });

  app.post('/api/customer/login', authLimiter, (req, res) => {
    const parsed = customerLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'সঠিক মোবাইল নম্বর ও পাসওয়ার্ড দিন।' });
      return;
    }
    const normalizedPhone = normalizeBdPhoneServer(parsed.data.phone);
    const account = readCustomerAccounts().find((a) => a.phone === normalizedPhone);
    if (!account || !verifyPassword(parsed.data.password, account.passwordHash)) {
      res.status(401).json({ error: 'মোবাইল নম্বর অথবা পাসওয়ার্ড সঠিক নয়।' });
      return;
    }
    const token = signSessionToken({ kind: 'customer', sub: account.id });
    res.json({ token, profile: sanitizeCustomerOut(account) });
  });

  app.get('/api/customer/me', requireCustomerSession, (req: AuthedCustomerRequest, res) => {
    if (!req.customerAccount) {
      res.status(401).json({ error: 'অননুমোদিত' });
      return;
    }
    res.json({ profile: sanitizeCustomerOut(req.customerAccount) });
  });

  const customerProfileUpdateSchema = z.object({
    name: z.string().min(2).max(120),
    division: z.string().min(2).max(80),
    district: z.string().min(2).max(80),
    upazila: z.string().max(80).optional().default(''),
    area: z.string().max(120).optional().default(''),
    postcode: z.string().max(20).optional().default(''),
    addressDetails: z.string().min(4).max(400),
  });

  app.put('/api/customer/profile', requireCustomerSession, (req: AuthedCustomerRequest, res) => {
    if (!req.customerAccount) {
      res.status(401).json({ error: 'অননুমোদিত' });
      return;
    }
    const parsed = customerProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'সঠিক নাম ও ঠিকানা দিন।' });
      return;
    }
    const accounts = readCustomerAccounts();
    const idx = accounts.findIndex((a) => a.id === req.customerAccount?.id);
    if (idx < 0) {
      res.status(404).json({ error: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
      return;
    }
    accounts[idx] = {
      ...accounts[idx],
      name: parsed.data.name.trim(),
      division: parsed.data.division.trim(),
      district: parsed.data.district.trim(),
      upazila: parsed.data.upazila.trim(),
      area: parsed.data.area.trim(),
      postcode: parsed.data.postcode.trim(),
      addressDetails: parsed.data.addressDetails.trim(),
      updatedAt: new Date().toISOString(),
    };
    writeCustomerAccounts(accounts);
    res.json({ profile: sanitizeCustomerOut(accounts[idx]) });
  });

  // Moderator ID Login & Session
  const moderatorLoginSchema = z.object({
    moderatorId: z.string().min(3).max(40),
    password: z.string().min(4).max(64),
  });

  app.post('/api/moderator/login', authLimiter, (req, res) => {
    const parsed = moderatorLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'মডারেটর আইডি ও পাসওয়ার্ড লিখুন।' });
      return;
    }
    const cleanId = parsed.data.moderatorId.trim().toLowerCase();
    const record = readModerators().find((m) => m.moderatorId.toLowerCase() === cleanId);
    if (!record || !record.isActive || !verifyPassword(parsed.data.password, record.passwordHash)) {
      res.status(401).json({ error: 'মডারেটর আইডি বা পাসওয়ার্ড সঠিক নয় অথবা অ্যাকাউন্ট নিষ্ক্রিয়।' });
      return;
    }
    const token = signSessionToken({
      kind: 'moderator',
      sub: record.moderatorId,
      role: record.role,
      email: record.linkedEmail,
    });
    res.json({
      token,
      moderator: {
        moderatorId: record.moderatorId,
        displayName: record.displayName,
        role: record.role,
        linkedEmail: record.linkedEmail || '',
        isActive: record.isActive,
        createdBy: record.createdBy,
        createdAt: record.createdAt,
      },
    });
  });

  app.get('/api/moderator/me', requireAdmin, (req: AuthedAdminRequest, res) => {
    res.json({ user: req.adminUser });
  });

  // Super Admin: Get & Change Primary Admin Gmail
  app.get('/api/admin/primary-email', requireAdmin, (_req, res) => {
    res.json({ primaryEmail: getPrimaryAdminEmail() });
  });

  app.post('/api/admin/primary-email', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধুমাত্র Super Admin প্রাইমারি অ্যাডমিন Gmail পরিবর্তন করতে পারবেন।' });
      return;
    }
    const parsed = z.object({ email: z.string().email().max(160) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'সঠিক Gmail ঠিকানা দিন।' });
      return;
    }
    const nextEmail = parsed.data.email.trim().toLowerCase();
    setPrimaryAdminEmail(nextEmail);
    const currentStaff = readStaffWhitelist().filter((s) => s.email.toLowerCase() !== nextEmail);
    writeStaffWhitelist([{ email: nextEmail, role: 'super_admin', isActive: true }, ...currentStaff]);
    res.json({ ok: true, primaryEmail: nextEmail });
  });

  // Super Admin: Create / Manage Moderator IDs
  app.get('/api/admin/moderators', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin' && req.adminUser?.role !== 'manager') {
      res.status(403).json({ error: 'Insufficient permissions.' });
      return;
    }
    const list = readModerators().map(({ passwordHash: _ignored, ...rest }) => rest);
    res.json({ moderators: list });
  });

  const createModeratorSchema = z.object({
    moderatorId: z.string().regex(/^[a-zA-Z0-9_-]{3,40}$/, 'শুধুমাত্র ইংরেজি অক্ষর, সংখ্যা, - বা _ ব্যবহার করুন'),
    displayName: z.string().min(2).max(80),
    role: z.enum(['moderator', 'manager', 'order_manager', 'inventory_manager']),
    linkedEmail: z.string().email().max(160).optional().or(z.literal('')),
    password: z.string().min(4).max(64),
  });

  app.post('/api/admin/moderators', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'শুধুমাত্র Super Admin নতুন মডারেটর আইডি তৈরি করতে পারবেন।' });
      return;
    }
    const parsed = createModeratorSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'মডারেটর আইডি, নাম ও কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড সঠিকভাবে লিখুন।' });
      return;
    }
    const list = readModerators();
    const cleanId = parsed.data.moderatorId.trim();
    if (list.some((m) => m.moderatorId.toLowerCase() === cleanId.toLowerCase())) {
      res.status(409).json({ error: 'এই মডারেটর আইডিটি ইতিমধ্যে তৈরি করা আছে।' });
      return;
    }
    const rec: StoredModeratorRecord = {
      moderatorId: cleanId,
      displayName: parsed.data.displayName.trim(),
      role: parsed.data.role,
      linkedEmail: parsed.data.linkedEmail ? parsed.data.linkedEmail.trim().toLowerCase() : '',
      passwordHash: hashPassword(parsed.data.password),
      isActive: true,
      createdBy: req.adminUser.email,
      createdAt: new Date().toISOString(),
    };
    list.unshift(rec);
    writeModerators(list);
    const { passwordHash: _ignored, ...safeOut } = rec;
    res.json({ moderator: safeOut });
  });

  app.patch('/api/admin/moderators/:moderatorId', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can update moderator IDs.' });
      return;
    }
    const targetId = String(req.params.moderatorId || '').trim().toLowerCase();
    const patchSchema = z.object({
      isActive: z.boolean().optional(),
      role: z.enum(['moderator', 'manager', 'order_manager', 'inventory_manager']).optional(),
      password: z.string().min(4).max(64).optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload' });
      return;
    }
    const list = readModerators();
    const idx = list.findIndex((m) => m.moderatorId.toLowerCase() === targetId);
    if (idx < 0) {
      res.status(404).json({ error: 'Moderator ID not found' });
      return;
    }
    list[idx] = {
      ...list[idx],
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.password ? { passwordHash: hashPassword(parsed.data.password) } : {}),
    };
    writeModerators(list);
    const { passwordHash: _ignored, ...safeOut } = list[idx];
    res.json({ moderator: safeOut });
  });

  app.delete('/api/admin/moderators/:moderatorId', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can delete moderator IDs.' });
      return;
    }
    const targetId = String(req.params.moderatorId || '').trim().toLowerCase();
    const next = readModerators().filter((m) => m.moderatorId.toLowerCase() !== targetId);
    writeModerators(next);
    res.json({ ok: true });
  });

  // Sync authorized staff list from Super Admin
  const staffSyncSchema = z.object({
    staff: z.array(
      z.object({
        email: z.string().email().max(160),
        role: z.enum(['super_admin', 'manager', 'moderator', 'order_manager', 'inventory_manager']),
        isActive: z.boolean(),
      })
    ).max(100),
  });

  app.post('/api/admin/staff-sync', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Admin can update staff whitelist.' });
      return;
    }
    const parsed = staffSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid staff payload', details: parsed.error.flatten() });
      return;
    }
    writeStaffWhitelist(parsed.data.staff);
    res.json({ ok: true, count: parsed.data.staff.length });
  });

  // Integrations status (never sends raw secret values to client)
  app.get('/api/admin/integrations/status', requireAdmin, (_req, res) => {
    const vault = readSecretsVault();
    res.json({
      steadfast: {
        configured: Boolean(vault.steadfastApiKey && vault.steadfastSecretKey),
        enabled: Boolean(vault.steadfastEnabled),
        apiKeyMasked: maskSecret(vault.steadfastApiKey),
        secretKeyMasked: maskSecret(vault.steadfastSecretKey),
        hasWebhookToken: Boolean(vault.steadfastWebhookToken),
      },
      sms: {
        configured: Boolean(vault.smsApiUrl && vault.smsApiKey),
        apiUrl: vault.smsApiUrl || '',
        senderId: vault.smsSenderId || '',
        apiKeyMasked: maskSecret(vault.smsApiKey),
      },
      whatsapp: {
        configured: Boolean(vault.whatsappCloudToken && vault.whatsappPhoneNumberId),
        phoneNumberId: vault.whatsappPhoneNumberId || '',
        tokenMasked: maskSecret(vault.whatsappCloudToken),
      },
      email: {
        configured: Boolean(vault.emailWebhookUrl),
        webhookUrlMasked: maskSecret(vault.emailWebhookUrl),
      },
      payments: {
        bkashConfigured: Boolean(vault.bkashAppKey && vault.bkashAppSecret && vault.bkashUsername),
        bkashBaseUrl: vault.bkashBaseUrl || '',
        nagadConfigured: Boolean(vault.nagadMerchantId && vault.nagadPrivateKey),
      },
    });
  });

  // Save encrypted integration credentials on server
  const integrationsSaveSchema = z.object({
    steadfastApiKey: z.string().max(256).optional(),
    steadfastSecretKey: z.string().max(256).optional(),
    steadfastWebhookToken: z.string().max(256).optional(),
    steadfastEnabled: z.boolean().optional(),
    smsApiUrl: z.string().max(400).optional(),
    smsApiKey: z.string().max(256).optional(),
    smsSenderId: z.string().max(64).optional(),
    whatsappCloudToken: z.string().max(512).optional(),
    whatsappPhoneNumberId: z.string().max(128).optional(),
    emailWebhookUrl: z.string().max(400).optional(),
    bkashAppKey: z.string().max(256).optional(),
    bkashAppSecret: z.string().max(256).optional(),
    bkashUsername: z.string().max(128).optional(),
    bkashPassword: z.string().max(256).optional(),
    bkashBaseUrl: z.string().max(300).optional(),
    nagadMerchantId: z.string().max(128).optional(),
    nagadPrivateKey: z.string().max(2048).optional(),
  });

  app.post('/api/admin/integrations/save', requireAdmin, (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role !== 'super_admin' && req.adminUser?.role !== 'manager') {
      res.status(403).json({ error: 'Insufficient permissions to update integration credentials.' });
      return;
    }
    const parsed = integrationsSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid integration settings', details: parsed.error.flatten() });
      return;
    }
    const current = readSecretsVault();
    const d = parsed.data;
    const updated: ServerSecretsVault = {
      ...current,
      ...(d.steadfastApiKey !== undefined && d.steadfastApiKey !== '' ? { steadfastApiKey: d.steadfastApiKey.trim() } : {}),
      ...(d.steadfastSecretKey !== undefined && d.steadfastSecretKey !== '' ? { steadfastSecretKey: d.steadfastSecretKey.trim() } : {}),
      ...(d.steadfastWebhookToken !== undefined && d.steadfastWebhookToken !== '' ? { steadfastWebhookToken: d.steadfastWebhookToken.trim() } : {}),
      ...(d.steadfastEnabled !== undefined ? { steadfastEnabled: d.steadfastEnabled } : {}),
      ...(d.smsApiUrl !== undefined ? { smsApiUrl: d.smsApiUrl.trim() } : {}),
      ...(d.smsApiKey !== undefined && d.smsApiKey !== '' ? { smsApiKey: d.smsApiKey.trim() } : {}),
      ...(d.smsSenderId !== undefined ? { smsSenderId: d.smsSenderId.trim() } : {}),
      ...(d.whatsappCloudToken !== undefined && d.whatsappCloudToken !== '' ? { whatsappCloudToken: d.whatsappCloudToken.trim() } : {}),
      ...(d.whatsappPhoneNumberId !== undefined ? { whatsappPhoneNumberId: d.whatsappPhoneNumberId.trim() } : {}),
      ...(d.emailWebhookUrl !== undefined ? { emailWebhookUrl: d.emailWebhookUrl.trim() } : {}),
      ...(d.bkashAppKey !== undefined && d.bkashAppKey !== '' ? { bkashAppKey: d.bkashAppKey.trim() } : {}),
      ...(d.bkashAppSecret !== undefined && d.bkashAppSecret !== '' ? { bkashAppSecret: d.bkashAppSecret.trim() } : {}),
      ...(d.bkashUsername !== undefined && d.bkashUsername !== '' ? { bkashUsername: d.bkashUsername.trim() } : {}),
      ...(d.bkashPassword !== undefined && d.bkashPassword !== '' ? { bkashPassword: d.bkashPassword.trim() } : {}),
      ...(d.bkashBaseUrl !== undefined && d.bkashBaseUrl !== '' ? { bkashBaseUrl: d.bkashBaseUrl.trim() } : {}),
      ...(d.nagadMerchantId !== undefined ? { nagadMerchantId: d.nagadMerchantId.trim() } : {}),
      ...(d.nagadPrivateKey !== undefined && d.nagadPrivateKey !== '' ? { nagadPrivateKey: d.nagadPrivateKey.trim() } : {}),
    };
    writeSecretsVault(updated);
    res.json({ ok: true });
  });

  // Steadfast Courier: Check Account Balance
  app.get('/api/admin/steadfast/balance', requireAdmin, async (_req, res) => {
    const vault = readSecretsVault();
    if (!vault.steadfastApiKey || !vault.steadfastSecretKey) {
      res.status(400).json({ error: 'Steadfast API Key এবং Secret Key কনফিগার করা হয়নি।' });
      return;
    }
    try {
      const response = await fetch(`${STEADFAST_BASE_URL}/get_balance`, {
        method: 'GET',
        headers: {
          'Api-Key': vault.steadfastApiKey,
          'Secret-Key': vault.steadfastSecretKey,
          'Content-Type': 'application/json',
        },
      });
      const parsedResp = await safeReadUpstreamJson(response);
      if (!parsedResp.okJson) {
        res.status(502).json({
          error: `Steadfast সার্ভার থেকে অবৈধ বা খালি উত্তর এসেছে (${response.status})।`,
        });
        return;
      }
      if (!response.ok) {
        res.status(response.status).json({
          error: String(parsedResp.data?.message || 'Steadfast API ব্যর্থ হয়েছে।'),
          data: parsedResp.data,
        });
        return;
      }
      res.json(parsedResp.data);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Steadfast সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' });
    }
  });

  // Steadfast Courier: Create Consignment (Official Packzy API v1)
  const steadfastCreateSchema = z.object({
    invoice: z.string().min(3).max(50),
    recipient_name: z.string().min(2).max(100),
    recipient_phone: z.string().regex(/^01[3-9][0-9]{8}$/, 'Valid 11-digit BD phone (01XXXXXXXXX) required'),
    recipient_address: z.string().min(5).max(250),
    cod_amount: z.number().min(0),
    note: z.string().max(250).optional(),
    forceDuplicate: z.boolean().optional(),
  });

  app.post('/api/admin/steadfast/create-order', requireAdmin, async (req: AuthedAdminRequest, res) => {
    if (req.adminUser?.role === 'inventory_manager') {
      res.status(403).json({ error: 'Inventory managers cannot dispatch courier consignments.' });
      return;
    }
    const parsed = steadfastCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Steadfast consignment fields', details: parsed.error.flatten() });
      return;
    }
    const vault = readSecretsVault();
    if (!vault.steadfastApiKey || !vault.steadfastSecretKey) {
      res.status(400).json({ error: 'Steadfast API Key ও Secret Key আগে সেটআপ করুন।' });
      return;
    }

    const locks = readConsignmentLocks();
    if (locks[parsed.data.invoice] && !parsed.data.forceDuplicate) {
      res.status(409).json({
        error: `এই ইনভয়েসে ইতিমধ্যে কুরিয়ার বুকিং (${locks[parsed.data.invoice].consignmentId}) তৈরি করা আছে।`,
        existing: locks[parsed.data.invoice],
      });
      return;
    }

    try {
      const response = await fetch(`${STEADFAST_BASE_URL}/create_order`, {
        method: 'POST',
        headers: {
          'Api-Key': vault.steadfastApiKey,
          'Secret-Key': vault.steadfastSecretKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          invoice: parsed.data.invoice,
          recipient_name: parsed.data.recipient_name,
          recipient_phone: parsed.data.recipient_phone,
          recipient_address: parsed.data.recipient_address,
          cod_amount: parsed.data.cod_amount,
          note: parsed.data.note || '',
        }),
      });

      const parsedResp = await safeReadUpstreamJson(response);
      if (!parsedResp.okJson) {
        res.status(502).json({
          error: `Steadfast সার্ভার থেকে অবৈধ বা খালি উত্তর এসেছে (${response.status})।`,
        });
        return;
      }
      const data = parsedResp.data as {
        status?: number;
        message?: string;
        consignment?: { consignment_id?: string | number; tracking_code?: string };
      };

      if (!response.ok || (data.status && data.status !== 200)) {
        res.status(response.ok ? 400 : response.status).json({
          error: data?.message || 'Steadfast অর্ডার তৈরি করতে ব্যর্থ হয়েছে।',
          details: data,
        });
        return;
      }

      const consignmentId = String(data?.consignment?.consignment_id || '');
      const trackingCode = String(data?.consignment?.tracking_code || '');
      if (consignmentId) {
        locks[parsed.data.invoice] = {
          consignmentId,
          trackingCode,
          createdAt: new Date().toISOString(),
        };
        writeConsignmentLocks(locks);
      }

      res.json(data);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Steadfast API সংযোগ ত্রুটি।' });
    }
  });

  // Steadfast Courier: Check Delivery Status by Consignment ID
  app.get('/api/admin/steadfast/status/:consignmentId', requireAdmin, async (req, res) => {
    const cid = String(req.params.consignmentId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cid)) {
      res.status(400).json({ error: 'Invalid consignment ID' });
      return;
    }
    const vault = readSecretsVault();
    if (!vault.steadfastApiKey || !vault.steadfastSecretKey) {
      res.status(400).json({ error: 'Steadfast credentials not configured.' });
      return;
    }
    try {
      const response = await fetch(`${STEADFAST_BASE_URL}/status_by_cid/${encodeURIComponent(cid)}`, {
        method: 'GET',
        headers: {
          'Api-Key': vault.steadfastApiKey,
          'Secret-Key': vault.steadfastSecretKey,
          'Content-Type': 'application/json',
        },
      });
      const parsedResp = await safeReadUpstreamJson(response);
      if (!parsedResp.okJson) {
        res.status(502).json({
          error: `Steadfast সার্ভার থেকে অবৈধ বা খালি উত্তর এসেছে (${response.status})।`,
        });
        return;
      }
      if (!response.ok) {
        res.status(response.status).json({
          error: String(parsedResp.data?.message || 'Status fetch failed'),
          data: parsedResp.data,
        });
        return;
      }
      res.json(parsedResp.data);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Steadfast API সংযোগ ত্রুটি।' });
    }
  });

  // Steadfast Webhook Receiver
  app.post('/api/webhooks/steadfast', (req, res) => {
    const vault = readSecretsVault();
    if (vault.steadfastWebhookToken) {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (token !== vault.steadfastWebhookToken) {
        res.status(401).json({ error: 'Unauthorized webhook token' });
        return;
      }
    }
    const body = req.body || {};
    const record: WebhookEventRecord = {
      id: crypto.randomUUID(),
      consignmentId: String(body.consignment_id || ''),
      invoice: String(body.invoice || ''),
      status: String(body.status || ''),
      trackingMessage: String(body.tracking_message || ''),
      receivedAt: new Date().toISOString(),
      applied: false,
    };
    const events = readWebhookEvents();
    events.unshift(record);
    writeWebhookEvents(events);

    if (record.invoice) {
      const subs = readPushSubscriptions().filter((s) =>
        s.orderNumbers.includes(record.invoice)
      );
      if (subs.length > 0) {
        void dispatchWebPushBatch({
          targets: subs,
          category: 'courier',
          audience: 'order_customer',
          payload: {
            title: `কুরিয়ার আপডেট — অর্ডার #${record.invoice}`,
            body: record.trackingMessage
              ? `${record.trackingMessage} (স্ট্যাটাস: ${record.status})`
              : `আপনার অর্ডারের কুরিয়ার অবস্থা: ${record.status}`,
            url: `/track?order=${encodeURIComponent(record.invoice)}`,
            tag: `courier-${record.invoice}`,
            requireInteraction: true,
          },
        });
      }
    }

    res.json({ status: 'success', message: 'Webhook received' });
  });

  app.get('/api/admin/steadfast/webhooks', requireAdmin, (_req, res) => {
    res.json({ events: readWebhookEvents() });
  });

  app.post('/api/admin/steadfast/webhooks/:id/mark-applied', requireAdmin, (req, res) => {
    const id = String(req.params.id || '');
    const events = readWebhookEvents().map((e) => (e.id === id ? { ...e, applied: true } : e));
    writeWebhookEvents(events);
    res.json({ ok: true });
  });

  // Genuine Notification Dispatch (SMS / WhatsApp Business Cloud API / Email Webhook)
  const notifySchema = z.object({
    channel: z.enum(['sms', 'whatsapp', 'email']),
    recipient: z.string().min(3).max(160),
    message: z.string().min(1).max(1000),
    subject: z.string().max(200).optional(),
  });

  app.post('/api/admin/notifications/send', requireAdmin, async (req, res) => {
    const parsed = notifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ sent: false, error: 'Invalid notification payload' });
      return;
    }
    const vault = readSecretsVault();
    const { channel, recipient, message, subject } = parsed.data;

    try {
      if (channel === 'sms') {
        if (!vault.smsApiUrl || !vault.smsApiKey) {
          res.json({ sent: false, providerMessage: 'SMS গেটওয়ে API URL/Key সেট করা নেই।' });
          return;
        }
        const url = new URL(vault.smsApiUrl);
        if (!['http:', 'https:'].includes(url.protocol)) {
          res.status(400).json({ sent: false, providerMessage: 'Invalid SMS API URL scheme' });
          return;
        }
        const resp = await fetch(url.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vault.smsApiKey}` },
          body: JSON.stringify({
            api_key: vault.smsApiKey,
            senderid: vault.smsSenderId || 'NOORMAHAL',
            number: recipient,
            message,
          }),
        });
        const text = await resp.text();
        res.json({
          sent: resp.ok,
          providerMessage: resp.ok ? `SMS প্রেরিত (${resp.status})` : `SMS ব্যর্থ (${resp.status}): ${text.slice(0, 120)}`,
        });
        return;
      }

      if (channel === 'whatsapp') {
        if (!vault.whatsappCloudToken || !vault.whatsappPhoneNumberId) {
          res.json({ sent: false, providerMessage: 'WhatsApp Business Cloud API টোকেন সেট করা নেই।' });
          return;
        }
        const cleanPhone = recipient.replace(/[^0-9]/g, '');
        const resp = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(vault.whatsappPhoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${vault.whatsappCloudToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: cleanPhone.startsWith('880') ? cleanPhone : `88${cleanPhone}`,
              type: 'text',
              text: { body: message },
            }),
          }
        );
        const text = await resp.text();
        res.json({
          sent: resp.ok,
          providerMessage: resp.ok ? 'WhatsApp মেসেজ সফলভাবে প্রেরিত।' : `WhatsApp API ব্যর্থ (${resp.status}): ${text.slice(0, 120)}`,
        });
        return;
      }

      if (channel === 'email') {
        if (!vault.emailWebhookUrl) {
          res.json({ sent: false, providerMessage: 'Email Webhook URL সেট করা নেই।' });
          return;
        }
        const resp = await fetch(vault.emailWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: recipient, subject: subject || 'অর্ডার আপডেট', text: message }),
        });
        res.json({
          sent: resp.ok,
          providerMessage: resp.ok ? 'ইমেইল সফলভাবে প্রেরিত।' : `ইমেইল গেটওয়ে ব্যর্থ (${resp.status})`,
        });
        return;
      }
    } catch (err) {
      res.status(502).json({
        sent: false,
        providerMessage: err instanceof Error ? err.message : 'Notification dispatch failed',
      });
    }
  });

  // Secure Admin Image Upload (base64 data URI -> validated file in /uploads)
  const uploadSchema = z.object({
    filename: z.string().min(1).max(100),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    base64Data: z.string().min(10).max(3 * 1024 * 1024),
  });

  app.post('/api/admin/upload-image', requireAdmin, (req, res) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'ছবির ফরম্যাট বা সাইজ সঠিক নয় (সর্বোচ্চ ২MB JPG/PNG/WebP)।' });
      return;
    }
    const { mimeType, base64Data } = parsed.data;
    const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(rawBase64, 'base64');
    if (buffer.length > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'ছবির আকার ২MB এর বেশি হতে পারবে না।' });
      return;
    }

    // Verify magic bytes
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp = buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP';
    if ((mimeType === 'image/jpeg' && !isJpeg) || (mimeType === 'image/png' && !isPng) || (mimeType === 'image/webp' && !isWebp)) {
      res.status(400).json({ error: 'ফাইলের আসল টাইপ ম্যাচ করেনি।' });
      return;
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const safeFileName = `prod_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, safeFileName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.json({ url: `/uploads/${safeFileName}` });
  });

  // --- Web Push Notification APIs (Background Desktop & Mobile Notification Bar) ---
  app.get('/api/push/public-key', (_req, res) => {
    const { publicKey } = getOrCreateVapidKeys();
    res.json({ publicKey });
  });

  const pushSubscribeSchema = z.object({
    deviceId: z.string().min(4).max(120),
    platform: z.enum(['mobile', 'desktop']).optional().default('desktop'),
    phone: z.string().max(24).optional(),
    email: z.string().max(160).optional(),
    isAdmin: z.boolean().optional(),
    subscription: z.object({
      endpoint: z.string().url().max(1500),
      expirationTime: z.number().nullable().optional(),
      keys: z.object({
        p256dh: z.string().min(8).max(512),
        auth: z.string().min(4).max(256),
      }),
    }),
  });

  app.post('/api/push/subscribe', (req, res) => {
    const parsed = pushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid push subscription payload' });
      return;
    }
    const { deviceId, platform, phone, email, isAdmin, subscription } = parsed.data;
    const id = crypto.createHash('sha256').update(subscription.endpoint).digest('hex').slice(0, 24);
    const now = new Date().toISOString();
    const list = readPushSubscriptions();
    const idx = list.findIndex((s) => s.id === id || s.deviceId === deviceId);
    const cleanPhone = normalizePhoneDigits(phone);

    if (idx >= 0) {
      const existing = list[idx];
      list[idx] = {
        ...existing,
        id,
        deviceId,
        subscription,
        platform,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        ...(email ? { email: email.toLowerCase().trim() } : {}),
        ...(isAdmin !== undefined ? { isAdmin } : {}),
        updatedAt: now,
      };
    } else {
      list.unshift({
        id,
        deviceId,
        subscription,
        platform,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 240),
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        ...(email ? { email: email.toLowerCase().trim() } : {}),
        orderNumbers: [],
        ...(isAdmin !== undefined ? { isAdmin } : {}),
        createdAt: now,
        updatedAt: now,
      });
    }
    writePushSubscriptions(list);
    res.json({ ok: true, id });
  });

  app.post('/api/push/unsubscribe', (req, res) => {
    const endpoint = String(req.body?.endpoint || '');
    const deviceId = String(req.body?.deviceId || '');
    const next = readPushSubscriptions().filter(
      (s) => (endpoint ? s.subscription.endpoint !== endpoint : true) && (deviceId ? s.deviceId !== deviceId : true)
    );
    writePushSubscriptions(next);
    res.json({ ok: true });
  });

  const pushLinkOrderSchema = z.object({
    deviceId: z.string().max(120).optional(),
    endpoint: z.string().max(1500).optional(),
    orderNumber: z.string().min(3).max(50),
    phone: z.string().min(10).max(24),
    customerName: z.string().max(120).optional(),
    totalAmount: z.number().min(0).optional(),
    sendConfirmation: z.boolean().optional().default(true),
  });

  app.post('/api/push/link-order', async (req, res) => {
    try {
      const parsed = pushLinkOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid link-order payload' });
        return;
      }
      const { deviceId, endpoint, orderNumber, phone, customerName, totalAmount, sendConfirmation } = parsed.data;
      const cleanPhone = normalizePhoneDigits(phone);
      const list = readPushSubscriptions();
      let updatedAny = false;
      const matchedTargets: StoredPushSubscription[] = [];

      const nextList = list.map((sub) => {
        const matches =
          (deviceId && sub.deviceId === deviceId) ||
          (endpoint && sub.subscription.endpoint === endpoint) ||
          (cleanPhone && sub.phone === cleanPhone);
        if (matches) {
          updatedAny = true;
          const nextOrders = sub.orderNumbers.includes(orderNumber)
            ? sub.orderNumbers
            : [orderNumber, ...sub.orderNumbers].slice(0, 40);
          const updatedSub = {
            ...sub,
            phone: cleanPhone || sub.phone,
            orderNumbers: nextOrders,
            updatedAt: new Date().toISOString(),
          };
          matchedTargets.push(updatedSub);
          return updatedSub;
        }
        return sub;
      });

      if (updatedAny) {
        writePushSubscriptions(nextList);
      }

      if (sendConfirmation) {
        if (matchedTargets.length > 0) {
          await dispatchWebPushBatch({
            targets: matchedTargets,
            category: 'order',
            audience: 'order_customer',
            payload: {
              title: `অর্ডার গৃহীত হয়েছে — #${orderNumber}`,
              body: `ধন্যবাদ ${customerName || 'সম্মানিত ক্রেতা'}! আপনার অর্ডার #${orderNumber}${
                totalAmount ? ` (৳${totalAmount})` : ''
              } সফলভাবে গৃহীত হয়েছে। যেকোনো আপডেট ফোনে পৌঁছে যাবে।`,
              url: `/track?order=${encodeURIComponent(orderNumber)}`,
              tag: `order-new-${orderNumber}`,
              requireInteraction: true,
            },
          });
        }

        const adminSubs = nextList.filter((s) => s.isAdmin && !matchedTargets.some((m) => m.id === s.id));
        if (adminSubs.length > 0) {
          await dispatchWebPushBatch({
            targets: adminSubs,
            category: 'order',
            audience: 'admins',
            payload: {
              title: `নতুন অর্ডার এসেছে — #${orderNumber}`,
              body: `${customerName || 'নতুন ক্রেতা'} · ৳${totalAmount ?? 0}`,
              url: '/admin',
              tag: `admin-new-${orderNumber}`,
            },
          });
        }
      }

      res.json({ ok: true, linkedDevices: matchedTargets.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'অর্ডার পুশ লিংক করতে সমস্যা হয়েছে।' });
    }
  });

  app.get('/api/admin/push/stats', requireAdmin, (_req, res) => {
    const subs = readPushSubscriptions();
    const mobileCount = subs.filter((s) => s.platform === 'mobile').length;
    const desktopCount = subs.filter((s) => s.platform === 'desktop').length;
    const linkedOrdersCount = subs.reduce((sum, s) => sum + (s.orderNumbers?.length || 0), 0);
    res.json({
      totalSubscribers: subs.length,
      mobileCount,
      desktopCount,
      linkedOrdersCount,
      recentLogs: readPushLogs(),
    });
  });

  const pushBroadcastSchema = z.object({
    title: z.string().min(2).max(160),
    body: z.string().min(2).max(500),
    url: z.string().max(400).optional().default('/'),
    image: z.string().max(600).optional(),
    category: z.enum(['offer', 'order', 'product', 'store', 'broadcast', 'courier']).optional().default('broadcast'),
    audience: z.enum(['all', 'admins']).optional().default('all'),
  });

  app.post('/api/admin/push/broadcast', requireAdmin, async (req, res) => {
    try {
      const parsed = pushBroadcastSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'সঠিক শিরোনাম ও মেসেজ লিখুন।' });
        return;
      }
      const { title, body, url, image, category, audience } = parsed.data;
      const allSubs = readPushSubscriptions();
      const targets = audience === 'admins' ? allSubs.filter((s) => s.isAdmin) : allSubs;

      const result = await dispatchWebPushBatch({
        targets,
        category,
        audience,
        payload: {
          title,
          body,
          url,
          ...(image ? { image } : {}),
          requireInteraction: category === 'offer',
        },
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ব্রডকাস্ট পাঠাতে সমস্যা হয়েছে।' });
    }
  });

  const pushOrderUpdateSchema = z.object({
    orderNumber: z.string().min(3).max(50),
    customerPhone: z.string().min(6).max(24),
    customerName: z.string().max(120).optional(),
    title: z.string().min(2).max(160),
    body: z.string().min(2).max(500),
  });

  app.post('/api/admin/push/order-update', requireAdmin, async (req, res) => {
    try {
      const parsed = pushOrderUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid order push payload' });
        return;
      }
      const { orderNumber, customerPhone, title, body } = parsed.data;
      const cleanPhone = normalizePhoneDigits(customerPhone);
      const targets = readPushSubscriptions().filter(
        (s) =>
          (s.orderNumbers || []).includes(orderNumber) ||
          (cleanPhone && s.phone === cleanPhone)
      );
      const result = await dispatchWebPushBatch({
        targets,
        category: 'order',
        audience: 'order_customer',
        payload: {
          title,
          body,
          url: `/track?order=${encodeURIComponent(orderNumber)}`,
          tag: `order-${orderNumber}`,
          requireInteraction: true,
        },
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'অর্ডার পুশ পাঠাতে সমস্যা হয়েছে।' });
    }
  });

  // Ensure every unknown /api/* route returns structured JSON (never HTML fallback)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'অনুরোধকৃত API এন্ডপয়েন্ট পাওয়া যায়নি।' });
  });

  // Global JSON error handler for /api/* (handles malformed JSON, >4MB payload, and unexpected errors)
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const errObj = err as { type?: string; status?: number; message?: string };
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      res.status(413).json({ error: 'রিকোয়েস্টের আকার ৪MB-এর বেশি হতে পারবে না।' });
      return;
    }
    if (err instanceof SyntaxError || errObj?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'অবৈধ JSON রিকোয়েস্ট ডেটা পাঠানো হয়েছে।' });
      return;
    }
    res.status(errObj?.status && errObj.status >= 400 ? errObj.status : 500).json({
      error: errObj?.message || 'সার্ভারে একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।',
    });
  });

  const httpServer = http.createServer(app);

  // Frontend serving: Vite middleware in dev, static dist/ in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

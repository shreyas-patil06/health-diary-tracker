import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  calculateAge,
  calculateBmi,
  checkDatabaseHealth,
  dbAll,
  dbGet,
  dbInsertIgnore,
  dbRun,
  initDatabase,
  isUsingMysql,
  logActivity,
  nowIso,
  toSqlDateTime,
  todayDateStr,
} from './server/db.ts';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  validateProfilePhoto,
  verifyPassword,
} from './server/security.ts';
import {
  adminSetupSchema,
  changePasswordSchema,
  contactSchema,
  forgotPasswordSchema,
  loginSchema,
  medicationHistoryUpdateSchema,
  medicationSchema,
  notificationSettingsSchema,
  profileUpdateSchema,
  registerSchema,
  reminderLogSchema,
  reminderSchema,
  reminderUpdateSchema,
  resetPasswordSchema,
  vitalSchema,
} from './server/validation.ts';

// Stateless signed session secret for MySQL mode (avoids creating an extra user_sessions table in MySQL).
// Falls back to a random per-process key when SESSION_SECRET is unset (never hardcoded).
const hasEnvSessionSecret = Boolean(process.env.SESSION_SECRET?.trim());
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
if (!hasEnvSessionSecret && process.env.DB_DRIVER?.trim().toLowerCase() === 'mysql') {
  console.warn(
    '[Auth] Warning: SESSION_SECRET is not set in .env; using a temporary per-process key. Set SESSION_SECRET to preserve login sessions across restarts.'
  );
}

// In-memory revocation tracking for stateless MySQL-mode tokens
const revokedTokenHashes = new Map<string, number>(); // tokenHash -> expMs
const userInvalidatedBefore = new Map<number, number>(); // userId -> timestampMs
const exemptTokenHashes = new Map<string, number>(); // tokenHash -> expMs (kept session on password change)

function pruneSessionMaps(): void {
  const now = Date.now();
  for (const [k, exp] of revokedTokenHashes) {
    if (exp <= now) revokedTokenHashes.delete(k);
  }
  for (const [k, exp] of exemptTokenHashes) {
    if (exp <= now) exemptTokenHashes.delete(k);
  }
}

interface SignedSessionPayload {
  uid: number;
  iat: number;
  exp: number;
  jti: string;
}

function signSessionToken(userId: number, rememberMe: boolean): { token: string; expiresAt: string } {
  const now = Date.now();
  const days = rememberMe ? 14 : 1;
  const exp = now + days * 24 * 60 * 60 * 1000;
  const payload: SignedSessionPayload = {
    uid: userId,
    iat: now,
    exp,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return {
    token: `hdt.${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

function verifySignedSessionToken(token: string): SignedSessionPayload | null {
  if (!token.startsWith('hdt.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (
      typeof parsed.uid !== 'number' ||
      !Number.isSafeInteger(parsed.uid) ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function parseDbTimestampMs(raw: string): number {
  if (!raw) return 0;
  if (raw.includes('T')) return new Date(raw).getTime();
  return new Date(`${raw.replace(' ', 'T')}Z`).getTime();
}

function formatDateTimeForDb(value: string | Date): string {
  if (isUsingMysql()) return toSqlDateTime(value);
  return value instanceof Date ? value.toISOString() : value;
}

function dateStartBound(dateStr: string): string {
  return isUsingMysql() ? `${dateStr} 00:00:00` : `${dateStr}T00:00:00`;
}

function dateEndBound(dateStr: string): string {
  return isUsingMysql() ? `${dateStr} 23:59:59` : `${dateStr}T23:59:59`;
}

function normalizeTimeForDb(hhmm: string): string {
  const clean = hhmm.trim().slice(0, 5);
  return isUsingMysql() ? `${clean}:00` : clean;
}

function formatTimeForApi(raw: unknown): string {
  return String(raw ?? '').slice(0, 5);
}

// Express 4 wrapper so rejected async handlers pass errors cleanly to the global error handler
function asyncHandler(
  fn: (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// Optional env-driven admin provisioning (never hardcode plaintext passwords)
async function syncEnvAdmin(): Promise<void> {
  const envAdminPass = process.env.ADMIN_SETUP_PASSWORD?.trim();
  if (!envAdminPass) return;
  const envAdminEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@healthdiary.local').toLowerCase();
  const existing = await dbGet<{ id: number }>('SELECT id FROM users WHERE email = ?', [
    envAdminEmail,
  ]);
  const ts = nowIso();
  const hash = hashPassword(envAdminPass);
  if (existing) {
    await dbRun(
      "UPDATE users SET password_hash = ?, role = 'ADMIN', is_active = 1, updated_at = ? WHERE id = ?",
      [hash, ts, existing.id]
    );
  } else {
    const info = await dbRun(
      "INSERT INTO users (full_name, email, phone, password_hash, role, is_active, accepted_terms, created_at, updated_at) VALUES (?, ?, '', ?, 'ADMIN', 1, 1, ?, ?)",
      ['System Administrator', envAdminEmail, hash, ts, ts]
    );
    await dbInsertIgnore('INTO user_profiles (user_id, updated_at) VALUES (?, ?)', [
      info.insertId,
      ts,
    ]);
  }
}

interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: 'USER' | 'ADMIN';
  isActive: boolean;
  createdAt: string;
}

interface AuthRequest extends Request {
  authUser?: AuthUser;
  authTokenHash?: string;
  authTokenExpMs?: number;
}

const SESSION_COOKIE_NAME = 'hdt_session';

function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const value = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || xfProto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const maxAgeSec = (rememberMe ? 14 : 1) * 24 * 60 * 60;
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 10 ? token : null;
}

function isCsrfSafeForCookieMutation(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (req.headers['x-requested-with'] === 'fetch') {
    return true;
  }
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') {
    return false;
  }
  try {
    const originHost = new URL(origin).host;
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

async function authenticateRequest(req: AuthRequest, res: Response): Promise<boolean> {
  const bearerToken = getBearerToken(req);
  const cookieToken = !bearerToken
    ? parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME)
    : null;
  const token = bearerToken || (cookieToken && cookieToken.length > 10 ? cookieToken : null);

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return false;
  }

  // Enforce CSRF check on state-changing requests authenticated solely via cookie
  if (!bearerToken && cookieToken && !isCsrfSafeForCookieMutation(req)) {
    res.status(403).json({ error: 'Cross-site request rejected.' });
    return false;
  }

  const tokenHash = hashToken(token);

  if (isUsingMysql()) {
    pruneSessionMaps();
    if (revokedTokenHashes.has(tokenHash)) {
      res.status(401).json({ error: 'Session has been signed out. Please sign in again.' });
      return false;
    }

    const payload = verifySignedSessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
      return false;
    }
    if (payload.exp <= Date.now()) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return false;
    }

    const invalidatedAt = userInvalidatedBefore.get(payload.uid) || 0;
    if (payload.iat < invalidatedAt && !exemptTokenHashes.has(tokenHash)) {
      res.status(401).json({ error: 'Session invalidated. Please sign in again.' });
      return false;
    }

    const userRow = await dbGet<{
      id: number;
      full_name: string;
      email: string;
      phone: string;
      role: 'USER' | 'ADMIN';
      is_active: number;
      created_at: string;
    }>(
      'SELECT id, full_name, email, phone, role, is_active, created_at FROM users WHERE id = ?',
      [payload.uid]
    );

    if (!userRow) {
      res.status(401).json({ error: 'Account not found. Please sign in again.' });
      return false;
    }
    if (!userRow.is_active) {
      res.status(403).json({ error: 'Your account has been deactivated. Contact support.' });
      return false;
    }

    req.authUser = {
      id: Number(userRow.id),
      fullName: userRow.full_name,
      email: userRow.email,
      phone: userRow.phone || '',
      role: userRow.role,
      isActive: Boolean(userRow.is_active),
      createdAt: userRow.created_at,
    };
    req.authTokenHash = tokenHash;
    req.authTokenExpMs = payload.exp;
    return true;
  }

  // SQLite preview fallback mode uses user_sessions table
  const row = await dbGet<{
    id: number;
    full_name: string;
    email: string;
    phone: string;
    role: 'USER' | 'ADMIN';
    is_active: number;
    created_at: string;
    expires_at: string;
  }>(
    `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at, s.expires_at
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!row) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return false;
  }

  const expMs = parseDbTimestampMs(row.expires_at);
  if (expMs <= Date.now()) {
    await dbRun('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return false;
  }

  if (!row.is_active) {
    res.status(403).json({ error: 'Your account has been deactivated. Contact support.' });
    return false;
  }

  req.authUser = {
    id: Number(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
  req.authTokenHash = tokenHash;
  req.authTokenExpMs = expMs;
  return true;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  authenticateRequest(req, res)
    .then((ok) => {
      if (ok) next();
    })
    .catch(next);
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  authenticateRequest(req, res)
    .then((ok) => {
      if (!ok) return;
      if (req.authUser?.role !== 'ADMIN') {
        res.status(403).json({ error: 'Administrator access required.' });
        return;
      }
      next();
    })
    .catch(next);
}

async function createSession(
  userId: number,
  rememberMe: boolean
): Promise<{ token: string; expiresAt: string }> {
  if (isUsingMysql()) {
    return signSessionToken(userId, rememberMe);
  }
  const token = generateOpaqueToken();
  const tokenHash = hashToken(token);
  const days = rememberMe ? 14 : 1;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await dbRun(
    'INSERT INTO user_sessions (user_id, token_hash, remember_me, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
    [userId, tokenHash, rememberMe ? 1 : 0, expiresAt, nowIso()]
  );
  return { token, expiresAt };
}

async function revokeAllUserSessions(
  userId: number,
  keepTokenHash?: string,
  keepExpMs?: number
): Promise<void> {
  if (isUsingMysql()) {
    userInvalidatedBefore.set(userId, Date.now());
    if (keepTokenHash && keepExpMs) {
      exemptTokenHashes.set(keepTokenHash, keepExpMs);
    }
    return;
  }
  if (keepTokenHash) {
    await dbRun('DELETE FROM user_sessions WHERE user_id = ? AND token_hash != ?', [
      userId,
      keepTokenHash,
    ]);
  } else {
    await dbRun('DELETE FROM user_sessions WHERE user_id = ?', [userId]);
  }
}

function parseValidationError(err: z.ZodError): { error: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return {
    error: err.issues[0]?.message || 'Please check the form fields and try again.',
    fields,
  };
}

function mapVitalRow(row: Record<string, unknown>) {
  return {
    id: Number(row.id),
    type: row.type,
    systolic: row.systolic != null ? Number(row.systolic) : null,
    diastolic: row.diastolic != null ? Number(row.diastolic) : null,
    heartRate: row.heart_rate != null ? Number(row.heart_rate) : null,
    temperature: row.temperature != null ? Number(row.temperature) : null,
    tempUnit: row.temp_unit,
    bloodSugar: row.blood_sugar != null ? Number(row.blood_sugar) : null,
    sugarUnit: row.sugar_unit,
    sugarType: row.sugar_type,
    weightKg: row.weight_kg != null ? Number(row.weight_kg) : null,
    heightCm: row.height_cm != null ? Number(row.height_cm) : null,
    bmi: row.bmi != null ? Number(row.bmi) : null,
    notes: row.notes || '',
    measuredAt: row.measured_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function mapMedicationRow(row: Record<string, unknown>) {
  const reminders = await dbAll<{
    id: number;
    reminder_time: string;
    days_label: string;
    is_enabled: number;
  }>(
    'SELECT id, reminder_time, days_label, is_enabled FROM medication_reminders WHERE medication_id = ? ORDER BY reminder_time ASC',
    [Number(row.id)]
  );

  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    dosage: row.dosage,
    dosageUnit: row.dosage_unit,
    frequency: row.frequency,
    timing: row.timing,
    startDate: row.start_date,
    endDate: row.end_date || '',
    instructions: row.instructions || '',
    notes: row.notes || '',
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reminders: reminders.map((r) => ({
      id: Number(r.id),
      reminderTime: formatTimeForApi(r.reminder_time),
      daysLabel: r.days_label,
      isEnabled: Boolean(r.is_enabled),
    })),
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '3mb' }));

// Helper to parse numeric IDs safely
function parseIdParam(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

// ---------- HEALTH CHECK (executes SELECT 1) ----------
app.get(
  '/api/health',
  asyncHandler(async (_req, res) => {
    const health = await checkDatabaseHealth();
    res.status(health.ok ? 200 : 503).json({
      status: health.ok ? 'ok' : 'error',
      database: health.driver,
      selectOneOk: health.selectOneOk,
      mysqlConfigured: health.mysqlConfigured,
      mysqlConnected: health.mysqlConnected,
      ...(health.error ? { detail: health.error } : {}),
    });
  })
);

app.get(
  '/api/health/db',
  asyncHandler(async (_req, res) => {
    const health = await checkDatabaseHealth();
    const statusCode = health.ok && (!health.mysqlConfigured || health.mysqlConnected) ? 200 : 503;
    res.status(statusCode).json({
      status: statusCode === 200 ? 'ok' : 'degraded',
      database: health.driver,
      selectOneOk: health.selectOneOk,
      mysqlConfigured: health.mysqlConfigured,
      mysqlConnected: health.mysqlConnected,
      ...(health.error ? { message: health.error } : {}),
    });
  })
);

// ---------- PUBLIC CONTACT ----------
app.post(
  '/api/contact',
  asyncHandler(async (req, res) => {
    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const { name, email, subject, message } = parsed.data;
    const ts = nowIso();
    const info = await dbRun(
      'INSERT INTO contact_messages (name, email, subject, message, is_read, created_at) VALUES (?, ?, ?, ?, 0, ?)',
      [name, email.toLowerCase(), subject, message, ts]
    );

    await logActivity(
      null,
      'CONTACT',
      'CONTACT_SUBMITTED',
      `New contact inquiry from ${email.toLowerCase()}`
    );

    res.status(201).json({
      id: info.insertId,
      message: 'Your message has been received. We will respond shortly.',
    });
  })
);

// ---------- AUTH ROUTES ----------
app.get(
  '/api/auth/admin-status',
  asyncHandler(async (_req, res) => {
    const row = await dbGet<{ count: number }>(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'"
    );
    const envConfigured = Boolean(process.env.ADMIN_SETUP_PASSWORD?.trim());
    res.json({
      claimed: Number(row?.count ?? 0) > 0,
      envConfigured,
    });
  })
);

app.post(
  '/api/auth/setup-admin',
  asyncHandler(async (req, res) => {
    if (process.env.ADMIN_SETUP_PASSWORD?.trim()) {
      res.status(403).json({ error: 'Admin account is already managed by server configuration.' });
      return;
    }
    const existingAdmin = await dbGet<{ count: number }>(
      "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'"
    );
    if (Number(existingAdmin?.count ?? 0) > 0) {
      res.status(409).json({ error: 'An administrator account has already been configured.' });
      return;
    }

    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const dup = await dbGet('SELECT id FROM users WHERE email = ?', [email]);
    if (dup) {
      res.status(409).json({ error: 'That email address is already registered.' });
      return;
    }

    const ts = nowIso();
    const hash = hashPassword(parsed.data.password);
    const info = await dbRun(
      "INSERT INTO users (full_name, email, phone, password_hash, role, is_active, accepted_terms, created_at, updated_at) VALUES (?, ?, '', ?, 'ADMIN', 1, 1, ?, ?)",
      [parsed.data.fullName, email, hash, ts, ts]
    );
    const adminId = info.insertId;
    await dbRun('INSERT INTO user_profiles (user_id, updated_at) VALUES (?, ?)', [adminId, ts]);
    await logActivity(adminId, 'ADMIN', 'ADMIN_CREATED', 'Initial administrator account configured.');

    const session = await createSession(adminId, false);
    setSessionCookie(req, res, session.token, false);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: adminId,
        fullName: parsed.data.fullName,
        email,
        phone: '',
        role: 'ADMIN',
        isActive: true,
        createdAt: ts,
      },
    });
  })
);

app.post(
  '/api/auth/register',
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const { fullName, phone, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();

    const existing = await dbGet('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({
        error: 'An account with this email address already exists.',
        fields: { email: 'Email is already registered.' },
      });
      return;
    }

    const ts = nowIso();
    const passwordHash = hashPassword(password);
    const info = await dbRun(
      "INSERT INTO users (full_name, email, phone, password_hash, role, is_active, accepted_terms, created_at, updated_at) VALUES (?, ?, ?, ?, 'USER', 1, 1, ?, ?)",
      [fullName, email, phone, passwordHash, ts, ts]
    );
    const userId = info.insertId;

    await dbRun('INSERT INTO user_profiles (user_id, updated_at) VALUES (?, ?)', [userId, ts]);
    await logActivity(userId, 'AUTH', 'USER_REGISTERED', `Account registered for ${fullName}.`);

    res.status(201).json({
      message: 'Account created successfully. You can now sign in.',
      user: { id: userId, fullName, email, role: 'USER' },
    });
  })
);

app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { password, rememberMe } = parsed.data;
    const expectedRole = req.body?.portal === 'ADMIN' ? 'ADMIN' : undefined;

    const user = await dbGet<{
      id: number;
      full_name: string;
      email: string;
      phone: string;
      password_hash: string;
      role: 'USER' | 'ADMIN';
      is_active: number;
      created_at: string;
    }>(
      'SELECT id, full_name, email, phone, password_hash, role, is_active, created_at FROM users WHERE email = ?',
      [email]
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }

    if (expectedRole === 'ADMIN' && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'This portal is restricted to administrator accounts.' });
      return;
    }

    if (!user.is_active) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const userId = Number(user.id);
    const session = await createSession(userId, Boolean(rememberMe));
    await logActivity(userId, 'AUTH', 'LOGIN', `${user.role} signed in.`);

    const profile = await dbGet<{ profile_photo_url: string | null }>(
      'SELECT profile_photo_url FROM user_profiles WHERE user_id = ?',
      [userId]
    );

    setSessionCookie(req, res, session.token, Boolean(rememberMe));
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: userId,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
        isActive: Boolean(user.is_active),
        createdAt: user.created_at,
        profilePhotoUrl: profile?.profile_photo_url || null,
      },
    });
  })
);

app.post(
  '/api/auth/logout',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.authTokenHash) {
      if (isUsingMysql()) {
        revokedTokenHashes.set(req.authTokenHash, req.authTokenExpMs || Date.now() + 86400000);
        exemptTokenHashes.delete(req.authTokenHash);
      } else {
        await dbRun('DELETE FROM user_sessions WHERE token_hash = ?', [req.authTokenHash]);
      }
    }
    if (req.authUser) {
      await logActivity(req.authUser.id, 'AUTH', 'LOGOUT', 'Signed out of account.');
    }
    clearSessionCookie(req, res);
    res.json({ message: 'Signed out successfully.' });
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.authUser!;
    const profile = await dbGet<{
      profile_photo_url: string | null;
      email_notifications: number;
      browser_notifications: number;
    }>(
      'SELECT profile_photo_url, email_notifications, browser_notifications FROM user_profiles WHERE user_id = ?',
      [user.id]
    );

    res.json({
      user: {
        ...user,
        profilePhotoUrl: profile?.profile_photo_url || null,
        emailNotifications: profile ? Boolean(profile.email_notifications) : true,
        browserNotifications: profile ? Boolean(profile.browser_notifications) : true,
      },
    });
  })
);

app.post(
  '/api/auth/forgot-password',
  asyncHandler(async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const user = await dbGet<{ id: number; email: string }>(
      'SELECT id, email FROM users WHERE email = ?',
      [email]
    );

    if (user) {
      const userId = Number(user.id);
      const rawToken = generateOpaqueToken();
      const tokenHash = hashToken(rawToken);
      const expiresDate = new Date(Date.now() + 30 * 60 * 1000);
      const expiresAt = formatDateTimeForDb(expiresDate);
      const ts = nowIso();
      await dbRun('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL', [
        userId,
      ]);
      await dbRun(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)',
        [userId, tokenHash, expiresAt, ts]
      );
      await logActivity(userId, 'AUTH', 'RESET_REQUESTED', 'Password reset token generated.');
      const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
      if (!smtpConfigured) {
        console.info(
          `[Password Reset] SMTP not configured. Reset token created for user #${userId} (expires ${expiresDate.toISOString()}).`
        );
      }
    }

    res.json({
      message:
        'If an account exists for that email, a 30-minute reset link has been prepared. Configure SMTP environment variables to deliver reset emails automatically.',
    });
  })
);

app.post(
  '/api/auth/reset-password',
  asyncHandler(async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const tokenHash = hashToken(parsed.data.token);
    const row = await dbGet<{
      id: number;
      user_id: number;
      expires_at: string;
      used_at: string | null;
    }>('SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?', [
      tokenHash,
    ]);

    if (!row || row.used_at || parseDbTimestampMs(row.expires_at) <= Date.now()) {
      res.status(400).json({ error: 'This password reset token is invalid or has expired.' });
      return;
    }

    const ts = nowIso();
    const userId = Number(row.user_id);
    const newHash = hashPassword(parsed.data.password);
    await dbRun('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [
      newHash,
      ts,
      userId,
    ]);
    await dbRun('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?', [ts, Number(row.id)]);
    await revokeAllUserSessions(userId);
    await logActivity(userId, 'AUTH', 'PASSWORD_RESET', 'Password reset completed.');

    res.json({ message: 'Password updated successfully. Please sign in with your new password.' });
  })
);

app.post(
  '/api/auth/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const userId = req.authUser!.id;
    const userRow = await dbGet<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = ?',
      [userId]
    );

    if (!userRow || !verifyPassword(parsed.data.currentPassword, userRow.password_hash)) {
      res.status(400).json({
        error: 'Current password is incorrect.',
        fields: { currentPassword: 'Current password is incorrect.' },
      });
      return;
    }

    const ts = nowIso();
    const newHash = hashPassword(parsed.data.newPassword);
    await dbRun('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [
      newHash,
      ts,
      userId,
    ]);
    await revokeAllUserSessions(userId, req.authTokenHash, req.authTokenExpMs);
    await logActivity(userId, 'SECURITY', 'PASSWORD_CHANGED', 'Account password changed.');

    res.json({ message: 'Password updated successfully.' });
  })
);

// ---------- USER PROFILE & SETTINGS ----------
app.get(
  '/api/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const row = await dbGet<Record<string, unknown>>(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.created_at,
              p.date_of_birth, p.gender, p.height_cm, p.weight_kg, p.blood_group,
              p.address, p.profile_photo_url, p.email_notifications, p.browser_notifications, p.updated_at
       FROM users u
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE u.id = ?`,
      [userId]
    );

    if (!row) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const dob = (row.date_of_birth as string | null) || null;
    const heightCm = row.height_cm != null ? Number(row.height_cm) : null;
    const weightKg = row.weight_kg != null ? Number(row.weight_kg) : null;

    res.json({
      id: Number(row.id),
      fullName: row.full_name,
      email: row.email,
      phone: row.phone || '',
      role: row.role,
      dateOfBirth: dob,
      age: calculateAge(dob),
      gender: row.gender || '',
      heightCm,
      weightKg,
      bmi: calculateBmi(weightKg, heightCm),
      bloodGroup: row.blood_group || '',
      address: row.address || '',
      profilePhotoUrl: row.profile_photo_url || null,
      emailNotifications: Number(row.email_notifications ?? 1) !== 0,
      browserNotifications: Number(row.browser_notifications ?? 1) !== 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at || row.created_at,
    });
  })
);

app.put(
  '/api/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    let safePhoto: string | null | undefined;
    if (parsed.data.profilePhotoUrl !== undefined) {
      try {
        safePhoto = validateProfilePhoto(parsed.data.profilePhotoUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid photo.' });
        return;
      }
    }

    const userId = req.authUser!.id;
    const ts = nowIso();
    await dbRun('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?', [
      parsed.data.fullName,
      parsed.data.phone || '',
      ts,
      userId,
    ]);

    const existing = await dbGet<{ user_id: number; profile_photo_url: string | null }>(
      'SELECT user_id, profile_photo_url FROM user_profiles WHERE user_id = ?',
      [userId]
    );

    const photoToSave = safePhoto !== undefined ? safePhoto : existing?.profile_photo_url ?? null;

    if (existing) {
      await dbRun(
        `UPDATE user_profiles
         SET date_of_birth = ?, gender = ?, height_cm = ?, weight_kg = ?,
             blood_group = ?, address = ?, profile_photo_url = ?, updated_at = ?
         WHERE user_id = ?`,
        [
          parsed.data.dateOfBirth || null,
          parsed.data.gender || '',
          parsed.data.heightCm ?? null,
          parsed.data.weightKg ?? null,
          parsed.data.bloodGroup || '',
          parsed.data.address || '',
          photoToSave,
          ts,
          userId,
        ]
      );
    } else {
      await dbRun(
        `INSERT INTO user_profiles
         (user_id, date_of_birth, gender, height_cm, weight_kg, blood_group, address, profile_photo_url, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          parsed.data.dateOfBirth || null,
          parsed.data.gender || '',
          parsed.data.heightCm ?? null,
          parsed.data.weightKg ?? null,
          parsed.data.bloodGroup || '',
          parsed.data.address || '',
          photoToSave,
          ts,
        ]
      );
    }

    await logActivity(userId, 'PROFILE', 'PROFILE_UPDATED', 'Personal health profile updated.');

    res.json({
      message: 'Profile updated successfully.',
      age: calculateAge(parsed.data.dateOfBirth),
      bmi: calculateBmi(parsed.data.weightKg, parsed.data.heightCm),
      profilePhotoUrl: photoToSave,
    });
  })
);

app.put(
  '/api/settings/notifications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = notificationSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const userId = req.authUser!.id;
    const ts = nowIso();
    const emailNotif = parsed.data.emailNotifications ? 1 : 0;
    const browserNotif = parsed.data.browserNotifications ? 1 : 0;
    const existing = await dbGet<{ user_id: number }>(
      'SELECT user_id FROM user_profiles WHERE user_id = ?',
      [userId]
    );
    if (existing) {
      await dbRun(
        'UPDATE user_profiles SET email_notifications = ?, browser_notifications = ?, updated_at = ? WHERE user_id = ?',
        [emailNotif, browserNotif, ts, userId]
      );
    } else {
      await dbRun(
        'INSERT INTO user_profiles (user_id, email_notifications, browser_notifications, updated_at) VALUES (?, ?, ?, ?)',
        [userId, emailNotif, browserNotif, ts]
      );
    }
    await logActivity(userId, 'SETTINGS', 'PREFERENCES_UPDATED', 'Notification preferences saved.');
    res.json({ message: 'Notification preferences updated.' });
  })
);

// ---------- USER DASHBOARD SUMMARY ----------
async function getTodaySchedule(userId: number, dateStr: string) {
  const reminders = await dbAll<Record<string, unknown>>(
    `SELECT r.id AS reminder_id, r.medication_id, r.reminder_time, r.days_label, r.is_enabled,
            m.name AS med_name, m.dosage, m.dosage_unit, m.timing, m.instructions, m.category,
            m.start_date, m.end_date, m.is_active AS med_active,
            h.id AS history_id, h.status, h.notes AS history_notes, h.recorded_at
     FROM medication_reminders r
     JOIN medications m ON m.id = r.medication_id
     LEFT JOIN medication_history h
       ON h.reminder_id = r.id AND h.scheduled_date = ?
     WHERE r.user_id = ? AND r.is_enabled = 1 AND m.is_active = 1
       AND m.start_date <= ? AND (m.end_date IS NULL OR m.end_date >= ?)
     ORDER BY r.reminder_time ASC`,
    [dateStr, userId, dateStr, dateStr]
  );

  const now = new Date();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const isToday = dateStr === todayDateStr();

  return reminders.map((r) => {
    const time = formatTimeForApi(r.reminder_time);
    let computedStatus: 'TAKEN' | 'SKIPPED' | 'MISSED' | 'UPCOMING' = 'UPCOMING';
    if (r.status === 'TAKEN' || r.status === 'SKIPPED' || r.status === 'MISSED') {
      computedStatus = r.status;
    } else if (isToday && time < currentHHMM) {
      computedStatus = 'MISSED';
    } else if (dateStr < todayDateStr()) {
      computedStatus = 'MISSED';
    }

    return {
      reminderId: Number(r.reminder_id),
      medicationId: Number(r.medication_id),
      medicationName: String(r.med_name),
      category: String(r.category),
      dosage: `${r.dosage} ${r.dosage_unit}`,
      timing: String(r.timing),
      instructions: String(r.instructions || ''),
      reminderTime: time,
      daysLabel: String(r.days_label),
      scheduledDate: dateStr,
      status: computedStatus,
      recordedAt: (r.recorded_at as string) || null,
      notes: (r.history_notes as string) || '',
    };
  });
}

app.get(
  '/api/dashboard/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const today = todayDateStr();

    const totalVitalsRow = await dbGet<{ count: number }>(
      'SELECT COUNT(*) AS count FROM vital_signs WHERE user_id = ?',
      [userId]
    );
    const activeMedsRow = await dbGet<{ count: number }>(
      'SELECT COUNT(*) AS count FROM medications WHERE user_id = ? AND is_active = 1',
      [userId]
    );

    const latestBp = await dbGet<{ systolic: number; diastolic: number; measured_at: string }>(
      "SELECT systolic, diastolic, measured_at FROM vital_signs WHERE user_id = ? AND type = 'BLOOD_PRESSURE' ORDER BY measured_at DESC LIMIT 1",
      [userId]
    );
    const latestHr = await dbGet<{ heart_rate: number; measured_at: string }>(
      "SELECT heart_rate, measured_at FROM vital_signs WHERE user_id = ? AND type = 'HEART_RATE' ORDER BY measured_at DESC LIMIT 1",
      [userId]
    );
    const latestTemp = await dbGet<{ temperature: number; temp_unit: string; measured_at: string }>(
      "SELECT temperature, temp_unit, measured_at FROM vital_signs WHERE user_id = ? AND type = 'TEMPERATURE' ORDER BY measured_at DESC LIMIT 1",
      [userId]
    );
    const latestBmiRow = await dbGet<{
      bmi: number;
      weight_kg: number;
      height_cm: number;
      measured_at: string;
    }>(
      "SELECT bmi, weight_kg, height_cm, measured_at FROM vital_signs WHERE user_id = ? AND type = 'WEIGHT_HEIGHT' ORDER BY measured_at DESC LIMIT 1",
      [userId]
    );
    const profileRow = await dbGet<{
      weight_kg: number | null;
      height_cm: number | null;
      profile_photo_url: string | null;
    }>('SELECT weight_kg, height_cm, profile_photo_url FROM user_profiles WHERE user_id = ?', [
      userId,
    ]);

    const fallbackBmi = calculateBmi(
      profileRow?.weight_kg != null ? Number(profileRow.weight_kg) : null,
      profileRow?.height_cm != null ? Number(profileRow.height_cm) : null
    );

    const recentBp = (
      await dbAll<{ systolic: number; diastolic: number; measured_at: string }>(
        "SELECT systolic, diastolic, measured_at FROM vital_signs WHERE user_id = ? AND type = 'BLOOD_PRESSURE' ORDER BY measured_at DESC LIMIT 10",
        [userId]
      )
    )
      .reverse()
      .map((r) => ({
        systolic: Number(r.systolic),
        diastolic: Number(r.diastolic),
        measured_at: r.measured_at,
      }));

    const recentHr = (
      await dbAll<{ heart_rate: number; measured_at: string }>(
        "SELECT heart_rate, measured_at FROM vital_signs WHERE user_id = ? AND type = 'HEART_RATE' ORDER BY measured_at DESC LIMIT 10",
        [userId]
      )
    )
      .reverse()
      .map((r) => ({
        heart_rate: Number(r.heart_rate),
        measured_at: r.measured_at,
      }));

    const recentActivities = await dbAll<Record<string, unknown>>(
      'SELECT id, action, category, description, created_at FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 8',
      [userId]
    );

    const todaySchedule = await getTodaySchedule(userId, today);

    res.json({
      totalVitals: Number(totalVitalsRow?.count ?? 0),
      activeMedications: Number(activeMedsRow?.count ?? 0),
      profilePhotoUrl: profileRow?.profile_photo_url || null,
      latestBloodPressure: latestBp
        ? {
            systolic: Number(latestBp.systolic),
            diastolic: Number(latestBp.diastolic),
            measuredAt: latestBp.measured_at,
          }
        : null,
      latestHeartRate: latestHr
        ? { heartRate: Number(latestHr.heart_rate), measuredAt: latestHr.measured_at }
        : null,
      latestTemperature: latestTemp
        ? {
            temperature: Number(latestTemp.temperature),
            unit: latestTemp.temp_unit,
            measuredAt: latestTemp.measured_at,
          }
        : null,
      latestBmi: latestBmiRow
        ? {
            bmi: Number(latestBmiRow.bmi),
            weightKg: Number(latestBmiRow.weight_kg),
            heightCm: Number(latestBmiRow.height_cm),
            measuredAt: latestBmiRow.measured_at,
          }
        : fallbackBmi != null
        ? {
            bmi: fallbackBmi,
            weightKg: profileRow?.weight_kg != null ? Number(profileRow.weight_kg) : null,
            heightCm: profileRow?.height_cm != null ? Number(profileRow.height_cm) : null,
            measuredAt: null,
          }
        : null,
      todaySchedule,
      recentActivities,
      charts: {
        bloodPressure: recentBp,
        heartRate: recentHr,
      },
    });
  })
);

// ---------- VITAL SIGNS CRUD ----------
app.get(
  '/api/vitals',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const dateFrom = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from.trim())
      ? req.query.from.trim()
      : '';
    const dateTo = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to.trim())
      ? req.query.to.trim()
      : '';

    let sql = 'SELECT * FROM vital_signs WHERE user_id = ?';
    const params: Array<string | number> = [userId];

    if (
      typeFilter &&
      ['BLOOD_PRESSURE', 'HEART_RATE', 'TEMPERATURE', 'BLOOD_SUGAR', 'WEIGHT_HEIGHT'].includes(
        typeFilter
      )
    ) {
      sql += ' AND type = ?';
      params.push(typeFilter);
    }
    if (dateFrom) {
      sql += ' AND measured_at >= ?';
      params.push(dateStartBound(dateFrom));
    }
    if (dateTo) {
      sql += ' AND measured_at <= ?';
      params.push(dateEndBound(dateTo));
    }
    if (search) {
      sql += ' AND (LOWER(notes) LIKE ? OR LOWER(type) LIKE ?)';
      const pattern = `%${search}%`;
      params.push(pattern, pattern);
    }
    sql += ' ORDER BY measured_at DESC';

    const rows = await dbAll<Record<string, unknown>>(sql, params);
    res.json({ vitals: rows.map(mapVitalRow) });
  })
);

app.get(
  '/api/vitals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const row = await dbGet<Record<string, unknown>>(
      'SELECT * FROM vital_signs WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );
    if (!row) {
      res.status(404).json({ error: 'Vital record not found.' });
      return;
    }
    res.json({ vital: mapVitalRow(row) });
  })
);

app.post(
  '/api/vitals',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = vitalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const userId = req.authUser!.id;
    const d = parsed.data;
    const bmi = d.type === 'WEIGHT_HEIGHT' ? calculateBmi(d.weightKg, d.heightCm) : null;
    const ts = nowIso();
    const measuredAtDb = formatDateTimeForDb(d.measuredAt);

    const info = await dbRun(
      `INSERT INTO vital_signs
       (user_id, type, systolic, diastolic, heart_rate, temperature, temp_unit,
        blood_sugar, sugar_unit, sugar_type, weight_kg, height_cm, bmi, notes,
        measured_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        d.type,
        d.type === 'BLOOD_PRESSURE' ? d.systolic ?? null : null,
        d.type === 'BLOOD_PRESSURE' ? d.diastolic ?? null : null,
        d.type === 'HEART_RATE' ? d.heartRate ?? null : null,
        d.type === 'TEMPERATURE' ? d.temperature ?? null : null,
        d.type === 'TEMPERATURE' ? d.tempUnit : 'C',
        d.type === 'BLOOD_SUGAR' ? d.bloodSugar ?? null : null,
        d.type === 'BLOOD_SUGAR' ? d.sugarUnit : 'mg/dL',
        d.type === 'BLOOD_SUGAR' ? d.sugarType ?? null : null,
        d.type === 'WEIGHT_HEIGHT' ? d.weightKg ?? null : null,
        d.type === 'WEIGHT_HEIGHT' ? d.heightCm ?? null : null,
        bmi,
        d.notes || '',
        measuredAtDb,
        ts,
        ts,
      ]
    );

    if (d.type === 'WEIGHT_HEIGHT' && d.weightKg && d.heightCm) {
      await dbRun(
        'UPDATE user_profiles SET weight_kg = ?, height_cm = ?, updated_at = ? WHERE user_id = ?',
        [d.weightKg, d.heightCm, ts, userId]
      );
    }

    const label = d.type.replace('_', ' ').toLowerCase();
    await logActivity(userId, 'VITALS', 'VITAL_ADDED', `Recorded a new ${label} measurement.`);

    const created = await dbGet<Record<string, unknown>>(
      'SELECT * FROM vital_signs WHERE id = ? AND user_id = ?',
      [info.insertId, userId]
    );

    res.status(201).json({ vital: mapVitalRow(created!), message: 'Vital sign saved.' });
  })
);

app.put(
  '/api/vitals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const existing = await dbGet('SELECT id FROM vital_signs WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (!existing) {
      res.status(404).json({ error: 'Vital record not found.' });
      return;
    }

    const parsed = vitalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const d = parsed.data;
    const bmi = d.type === 'WEIGHT_HEIGHT' ? calculateBmi(d.weightKg, d.heightCm) : null;
    const ts = nowIso();
    const measuredAtDb = formatDateTimeForDb(d.measuredAt);

    await dbRun(
      `UPDATE vital_signs
       SET type = ?, systolic = ?, diastolic = ?, heart_rate = ?, temperature = ?, temp_unit = ?,
           blood_sugar = ?, sugar_unit = ?, sugar_type = ?, weight_kg = ?, height_cm = ?, bmi = ?,
           notes = ?, measured_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        d.type,
        d.type === 'BLOOD_PRESSURE' ? d.systolic ?? null : null,
        d.type === 'BLOOD_PRESSURE' ? d.diastolic ?? null : null,
        d.type === 'HEART_RATE' ? d.heartRate ?? null : null,
        d.type === 'TEMPERATURE' ? d.temperature ?? null : null,
        d.type === 'TEMPERATURE' ? d.tempUnit : 'C',
        d.type === 'BLOOD_SUGAR' ? d.bloodSugar ?? null : null,
        d.type === 'BLOOD_SUGAR' ? d.sugarUnit : 'mg/dL',
        d.type === 'BLOOD_SUGAR' ? d.sugarType ?? null : null,
        d.type === 'WEIGHT_HEIGHT' ? d.weightKg ?? null : null,
        d.type === 'WEIGHT_HEIGHT' ? d.heightCm ?? null : null,
        bmi,
        d.notes || '',
        measuredAtDb,
        ts,
        id,
        req.authUser!.id,
      ]
    );

    await logActivity(req.authUser!.id, 'VITALS', 'VITAL_UPDATED', `Updated vital record #${id}.`);
    const updated = await dbGet<Record<string, unknown>>(
      'SELECT * FROM vital_signs WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );

    res.json({ vital: mapVitalRow(updated!), message: 'Vital sign updated.' });
  })
);

app.delete(
  '/api/vitals/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const info = await dbRun('DELETE FROM vital_signs WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Vital record not found.' });
      return;
    }
    await logActivity(req.authUser!.id, 'VITALS', 'VITAL_DELETED', `Deleted vital record #${id}.`);
    res.json({ message: 'Vital record deleted.' });
  })
);

// ---------- MEDICATIONS CRUD ----------
app.get(
  '/api/medications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let sql = 'SELECT * FROM medications WHERE user_id = ?';
    const params: Array<string | number> = [userId];

    if (status === 'active') {
      sql += ' AND is_active = 1';
    } else if (status === 'completed') {
      sql += ' AND is_active = 0';
    }
    if (search) {
      sql += ' AND (LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR LOWER(instructions) LIKE ?)';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }
    sql += ' ORDER BY is_active DESC, created_at DESC';

    const rows = await dbAll<Record<string, unknown>>(sql, params);
    const medications = await Promise.all(rows.map((r) => mapMedicationRow(r)));
    res.json({ medications });
  })
);

app.get(
  '/api/medications/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }
    const row = await dbGet<Record<string, unknown>>(
      'SELECT * FROM medications WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );
    if (!row) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }
    res.json({ medication: await mapMedicationRow(row) });
  })
);

app.post(
  '/api/medications',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = medicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const d = parsed.data;
    const userId = req.authUser!.id;
    const ts = nowIso();

    if (d.endDate && d.endDate < d.startDate) {
      res.status(400).json({
        error: 'End date cannot be earlier than start date.',
        fields: { endDate: 'End date cannot be earlier than start date.' },
      });
      return;
    }

    const info = await dbRun(
      `INSERT INTO medications
       (user_id, name, category, dosage, dosage_unit, frequency, timing, start_date, end_date,
        instructions, notes, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        d.name,
        d.category,
        d.dosage,
        d.dosageUnit,
        d.frequency,
        d.timing,
        d.startDate,
        d.endDate || null,
        d.instructions || '',
        d.notes || '',
        d.isActive ? 1 : 0,
        ts,
        ts,
      ]
    );

    const medId = info.insertId;

    if (d.reminderTimes && d.reminderTimes.length > 0) {
      const uniqueTimes = [...new Set(d.reminderTimes.map(normalizeTimeForDb))];
      for (const time of uniqueTimes) {
        await dbInsertIgnore(
          'INTO medication_reminders (user_id, medication_id, reminder_time, days_label, is_enabled, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
          [userId, medId, time, 'Daily', ts, ts]
        );
      }
    }

    await logActivity(userId, 'MEDICATIONS', 'MED_ADDED', `Added medication record #${medId}.`);
    const created = await dbGet<Record<string, unknown>>(
      'SELECT * FROM medications WHERE id = ? AND user_id = ?',
      [medId, userId]
    );

    res
      .status(201)
      .json({ medication: await mapMedicationRow(created!), message: 'Medication added.' });
  })
);

app.put(
  '/api/medications/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }
    const existing = await dbGet('SELECT id FROM medications WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (!existing) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }

    const parsed = medicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const d = parsed.data;
    if (d.endDate && d.endDate < d.startDate) {
      res.status(400).json({ error: 'End date cannot be earlier than start date.' });
      return;
    }

    const ts = nowIso();
    await dbRun(
      `UPDATE medications
       SET name = ?, category = ?, dosage = ?, dosage_unit = ?, frequency = ?, timing = ?,
           start_date = ?, end_date = ?, instructions = ?, notes = ?, is_active = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [
        d.name,
        d.category,
        d.dosage,
        d.dosageUnit,
        d.frequency,
        d.timing,
        d.startDate,
        d.endDate || null,
        d.instructions || '',
        d.notes || '',
        d.isActive ? 1 : 0,
        ts,
        id,
        req.authUser!.id,
      ]
    );

    await logActivity(
      req.authUser!.id,
      'MEDICATIONS',
      'MED_UPDATED',
      `Updated medication record #${id}.`
    );
    const updated = await dbGet<Record<string, unknown>>(
      'SELECT * FROM medications WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );

    res.json({ medication: await mapMedicationRow(updated!), message: 'Medication updated.' });
  })
);

app.patch(
  '/api/medications/:id/toggle',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }
    const existing = await dbGet<{ id: number; name: string; is_active: number }>(
      'SELECT id, name, is_active FROM medications WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );

    if (!existing) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }

    const nextActive = existing.is_active ? 0 : 1;
    await dbRun(
      'UPDATE medications SET is_active = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [nextActive, nowIso(), id, req.authUser!.id]
    );
    await logActivity(
      req.authUser!.id,
      'MEDICATIONS',
      nextActive ? 'MED_ACTIVATED' : 'MED_DEACTIVATED',
      `${nextActive ? 'Reactivated' : 'Marked completed'} medication record #${id}.`
    );
    res.json({ isActive: Boolean(nextActive), message: 'Medication status updated.' });
  })
);

app.delete(
  '/api/medications/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid medication ID.' });
      return;
    }
    const existing = await dbGet<{ id: number }>(
      'SELECT id FROM medications WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Medication not found.' });
      return;
    }
    await dbRun('DELETE FROM medications WHERE id = ? AND user_id = ?', [id, req.authUser!.id]);
    await logActivity(
      req.authUser!.id,
      'MEDICATIONS',
      'MED_DELETED',
      `Deleted medication record #${id}.`
    );
    res.json({ message: 'Medication deleted.' });
  })
);

// ---------- MEDICATION REMINDERS & HISTORY CRUD ----------
app.get(
  '/api/reminders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const rows = await dbAll<Record<string, unknown>>(
      `SELECT r.id, r.medication_id, r.reminder_time, r.days_label, r.is_enabled, r.created_at,
              m.name AS med_name, m.dosage, m.dosage_unit, m.category, m.is_active AS med_active
       FROM medication_reminders r
       JOIN medications m ON m.id = r.medication_id
       WHERE r.user_id = ?
       ORDER BY r.reminder_time ASC`,
      [userId]
    );

    res.json({
      reminders: rows.map((r) => ({
        id: Number(r.id),
        medicationId: Number(r.medication_id),
        medicationName: r.med_name,
        category: r.category,
        dosage: `${r.dosage} ${r.dosage_unit}`,
        medicationActive: Boolean(r.med_active),
        reminderTime: formatTimeForApi(r.reminder_time),
        daysLabel: r.days_label,
        isEnabled: Boolean(r.is_enabled),
        createdAt: r.created_at,
      })),
    });
  })
);

app.get(
  '/api/reminders/today',
  requireAuth,
  asyncHandler(async (req, res) => {
    const dateParam =
      typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
        ? req.query.date
        : todayDateStr();
    res.json({
      date: dateParam,
      schedule: await getTodaySchedule(req.authUser!.id, dateParam),
    });
  })
);

app.post(
  '/api/reminders/log-status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = reminderLogSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const userId = req.authUser!.id;
    const rem = await dbGet<{
      id: number;
      medication_id: number;
      reminder_time: string;
      name: string;
    }>(
      `SELECT r.id, r.medication_id, r.reminder_time, m.name
       FROM medication_reminders r
       JOIN medications m ON m.id = r.medication_id
       WHERE r.id = ? AND r.user_id = ?`,
      [parsed.data.reminderId, userId]
    );

    if (!rem) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }

    const ts = nowIso();
    const existing = await dbGet<{ id: number }>(
      'SELECT id FROM medication_history WHERE reminder_id = ? AND scheduled_date = ?',
      [Number(rem.id), parsed.data.scheduledDate]
    );

    if (existing) {
      await dbRun(
        'UPDATE medication_history SET status = ?, notes = ?, recorded_at = ? WHERE id = ? AND user_id = ?',
        [parsed.data.status, parsed.data.notes || '', ts, Number(existing.id), userId]
      );
    } else {
      await dbRun(
        `INSERT INTO medication_history
         (user_id, medication_id, reminder_id, scheduled_date, scheduled_time, status, notes, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          Number(rem.medication_id),
          Number(rem.id),
          parsed.data.scheduledDate,
          normalizeTimeForDb(String(rem.reminder_time)),
          parsed.data.status,
          parsed.data.notes || '',
          ts,
        ]
      );
    }

    await logActivity(
      userId,
      'REMINDERS',
      `DOSE_${parsed.data.status}`,
      `Marked scheduled reminder #${Number(rem.id)} as ${parsed.data.status.toLowerCase()}.`
    );
    res.json({ message: `Marked as ${parsed.data.status.toLowerCase()}.` });
  })
);

app.get(
  '/api/reminders/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const rows = await dbAll<Record<string, unknown>>(
      `SELECT h.id, h.medication_id, h.scheduled_date, h.scheduled_time, h.status, h.notes, h.recorded_at,
              m.name AS med_name, m.dosage, m.dosage_unit
       FROM medication_history h
       JOIN medications m ON m.id = h.medication_id
       WHERE h.user_id = ?
       ORDER BY h.scheduled_date DESC, h.scheduled_time DESC
       LIMIT 200`,
      [userId]
    );

    res.json({
      history: rows.map((r) => ({
        id: Number(r.id),
        medicationId: Number(r.medication_id),
        medicationName: r.med_name,
        dosage: `${r.dosage} ${r.dosage_unit}`,
        scheduledDate: r.scheduled_date,
        scheduledTime: formatTimeForApi(r.scheduled_time),
        status: r.status,
        notes: r.notes || '',
        recordedAt: r.recorded_at,
      })),
    });
  })
);

app.put(
  '/api/reminders/history/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid history record ID.' });
      return;
    }
    const parsed = medicationHistoryUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const existing = await dbGet('SELECT id FROM medication_history WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (!existing) {
      res.status(404).json({ error: 'Medication history entry not found.' });
      return;
    }
    await dbRun(
      'UPDATE medication_history SET status = ?, notes = ?, recorded_at = ? WHERE id = ? AND user_id = ?',
      [parsed.data.status, parsed.data.notes || '', nowIso(), id, req.authUser!.id]
    );
    await logActivity(
      req.authUser!.id,
      'REMINDERS',
      'HISTORY_UPDATED',
      `Updated dose history record #${id}.`
    );
    res.json({ message: 'Dose history updated.' });
  })
);

app.delete(
  '/api/reminders/history/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid history record ID.' });
      return;
    }
    const info = await dbRun('DELETE FROM medication_history WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Medication history entry not found.' });
      return;
    }
    await logActivity(
      req.authUser!.id,
      'REMINDERS',
      'HISTORY_DELETED',
      `Deleted dose history record #${id}.`
    );
    res.json({ message: 'Dose history entry deleted.' });
  })
);

app.get(
  '/api/reminders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const r = await dbGet<Record<string, unknown>>(
      `SELECT r.id, r.medication_id, r.reminder_time, r.days_label, r.is_enabled, r.created_at,
              m.name AS med_name, m.dosage, m.dosage_unit, m.category, m.is_active AS med_active
       FROM medication_reminders r
       JOIN medications m ON m.id = r.medication_id
       WHERE r.id = ? AND r.user_id = ?`,
      [id, req.authUser!.id]
    );
    if (!r) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    res.json({
      reminder: {
        id: Number(r.id),
        medicationId: Number(r.medication_id),
        medicationName: r.med_name,
        category: r.category,
        dosage: `${r.dosage} ${r.dosage_unit}`,
        medicationActive: Boolean(r.med_active),
        reminderTime: formatTimeForApi(r.reminder_time),
        daysLabel: r.days_label,
        isEnabled: Boolean(r.is_enabled),
        createdAt: r.created_at,
      },
    });
  })
);

app.post(
  '/api/reminders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }

    const userId = req.authUser!.id;
    const med = await dbGet<{ id: number; name: string }>(
      'SELECT id, name FROM medications WHERE id = ? AND user_id = ?',
      [parsed.data.medicationId, userId]
    );

    if (!med) {
      res.status(404).json({ error: 'Selected medication not found.' });
      return;
    }

    const ts = nowIso();
    const uniqueTimes = [...new Set(parsed.data.reminderTimes.map(normalizeTimeForDb))];

    let addedCount = 0;
    for (const time of uniqueTimes) {
      const info = await dbInsertIgnore(
        'INTO medication_reminders (user_id, medication_id, reminder_time, days_label, is_enabled, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)',
        [userId, Number(med.id), time, parsed.data.daysLabel, ts, ts]
      );
      if (info.changes > 0) addedCount++;
    }

    await logActivity(
      userId,
      'REMINDERS',
      'REMINDER_SET',
      `Configured ${addedCount} reminder(s) for medication #${Number(med.id)}.`
    );
    res.status(201).json({
      addedCount,
      message:
        addedCount > 0
          ? `Added ${addedCount} reminder(s) for ${med.name}.`
          : 'Those reminder times already exist for this medication.',
    });
  })
);

app.put(
  '/api/reminders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const parsed = reminderUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(parseValidationError(parsed.error));
      return;
    }
    const existing = await dbGet<{ id: number; is_enabled: number; medication_id: number }>(
      'SELECT id, is_enabled, medication_id FROM medication_reminders WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );
    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    const dbTime = normalizeTimeForDb(parsed.data.reminderTime);
    const isEnabled =
      parsed.data.isEnabled !== undefined ? (parsed.data.isEnabled ? 1 : 0) : existing.is_enabled;

    await dbRun(
      'UPDATE medication_reminders SET reminder_time = ?, days_label = ?, is_enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [dbTime, parsed.data.daysLabel, isEnabled, nowIso(), id, req.authUser!.id]
    );
    await logActivity(
      req.authUser!.id,
      'REMINDERS',
      'REMINDER_UPDATED',
      `Updated reminder #${id}.`
    );
    res.json({
      message: 'Reminder updated.',
      reminder: {
        id,
        medicationId: Number(existing.medication_id),
        reminderTime: formatTimeForApi(dbTime),
        daysLabel: parsed.data.daysLabel,
        isEnabled: Boolean(isEnabled),
      },
    });
  })
);

app.patch(
  '/api/reminders/:id/toggle',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const existing = await dbGet<{ id: number; is_enabled: number }>(
      'SELECT id, is_enabled FROM medication_reminders WHERE id = ? AND user_id = ?',
      [id, req.authUser!.id]
    );

    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    const next = existing.is_enabled ? 0 : 1;
    await dbRun(
      'UPDATE medication_reminders SET is_enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?',
      [next, nowIso(), id, req.authUser!.id]
    );
    res.json({ isEnabled: Boolean(next) });
  })
);

app.delete(
  '/api/reminders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const info = await dbRun('DELETE FROM medication_reminders WHERE id = ? AND user_id = ?', [
      id,
      req.authUser!.id,
    ]);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }
    res.json({ message: 'Reminder removed.' });
  })
);

// ---------- HEALTH HISTORY ----------
app.get(
  '/api/history',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const dateFrom = typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from.trim())
      ? req.query.from.trim()
      : '';
    const dateTo = typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to.trim())
      ? req.query.to.trim()
      : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let vitalSql = 'SELECT * FROM vital_signs WHERE user_id = ?';
    const vitalParams: Array<string | number> = [userId];
    if (dateFrom) {
      vitalSql += ' AND measured_at >= ?';
      vitalParams.push(dateStartBound(dateFrom));
    }
    if (dateTo) {
      vitalSql += ' AND measured_at <= ?';
      vitalParams.push(dateEndBound(dateTo));
    }
    vitalSql += ' ORDER BY measured_at DESC';
    const vitals = (await dbAll<Record<string, unknown>>(vitalSql, vitalParams)).map(mapVitalRow);

    let medHistSql = `SELECT h.id, h.scheduled_date, h.scheduled_time, h.status, h.notes, h.recorded_at,
                             m.name AS med_name, m.dosage, m.dosage_unit, m.category
                      FROM medication_history h
                      JOIN medications m ON m.id = h.medication_id
                      WHERE h.user_id = ?`;
    const medParams: Array<string | number> = [userId];
    if (dateFrom) {
      medHistSql += ' AND h.scheduled_date >= ?';
      medParams.push(dateFrom);
    }
    if (dateTo) {
      medHistSql += ' AND h.scheduled_date <= ?';
      medParams.push(dateTo);
    }
    medHistSql += ' ORDER BY h.scheduled_date DESC, h.scheduled_time DESC';
    const medHistory = (await dbAll<Record<string, unknown>>(medHistSql, medParams)).map((r) => ({
      id: Number(r.id),
      medicationName: r.med_name,
      category: r.category,
      dosage: `${r.dosage} ${r.dosage_unit}`,
      scheduledDate: r.scheduled_date,
      scheduledTime: formatTimeForApi(r.scheduled_time),
      status: r.status,
      notes: r.notes || '',
      recordedAt: r.recorded_at,
    }));

    let actSql =
      'SELECT id, action, category, description, created_at FROM activity_logs WHERE user_id = ?';
    const actParams: Array<string | number> = [userId];
    if (dateFrom) {
      actSql += ' AND created_at >= ?';
      actParams.push(dateStartBound(dateFrom));
    }
    if (dateTo) {
      actSql += ' AND created_at <= ?';
      actParams.push(dateEndBound(dateTo));
    }
    actSql += ' ORDER BY created_at DESC LIMIT 150';
    const activities = await dbAll<Record<string, unknown>>(actSql, actParams);

    const filterSearch = (text: string) => !search || text.toLowerCase().includes(search);

    res.json({
      vitals: vitals.filter((v) => filterSearch(`${v.type} ${v.notes}`)),
      medicationHistory: medHistory.filter((m) =>
        filterSearch(`${m.medicationName} ${m.status} ${m.notes} ${m.category}`)
      ),
      activities: activities.filter((a) =>
        filterSearch(`${a.category} ${a.action} ${a.description}`)
      ),
    });
  })
);

// ---------- HEALTH REPORTS ----------
app.get(
  '/api/reports/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.authUser!.id;
    const daysParam = Number(req.query.days);
    const fromParam =
      typeof req.query.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
        ? req.query.from
        : '';
    const toParam =
      typeof req.query.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)
        ? req.query.to
        : '';

    const endDate = toParam || todayDateStr();
    let startDate = fromParam;
    if (!startDate) {
      const days = Number.isFinite(daysParam) && daysParam > 0 && daysParam <= 365 ? daysParam : 30;
      const d = new Date(`${endDate}T00:00:00`);
      d.setDate(d.getDate() - (days - 1));
      startDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
    }

    const vitals = (
      await dbAll<Record<string, unknown>>(
        'SELECT * FROM vital_signs WHERE user_id = ? AND measured_at >= ? AND measured_at <= ? ORDER BY measured_at ASC',
        [userId, dateStartBound(startDate), dateEndBound(endDate)]
      )
    ).map(mapVitalRow);

    const medLogs = await dbAll<{ status: string; scheduled_date: string }>(
      'SELECT status, scheduled_date FROM medication_history WHERE user_id = ? AND scheduled_date >= ? AND scheduled_date <= ?',
      [userId, startDate, endDate]
    );

    const takenCount = medLogs.filter((l) => l.status === 'TAKEN').length;
    const skippedCount = medLogs.filter((l) => l.status === 'SKIPPED').length;
    const missedCount = medLogs.filter((l) => l.status === 'MISSED').length;
    const totalLogs = takenCount + skippedCount + missedCount;
    const adherenceRate = totalLogs > 0 ? Math.round((takenCount / totalLogs) * 100) : null;

    const avg = (nums: number[]) =>
      nums.length > 0 ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)) : null;

    const bp = vitals.filter((v) => v.type === 'BLOOD_PRESSURE');
    const hr = vitals.filter((v) => v.type === 'HEART_RATE');
    const temp = vitals.filter((v) => v.type === 'TEMPERATURE');
    const sugar = vitals.filter((v) => v.type === 'BLOOD_SUGAR');
    const wh = vitals.filter((v) => v.type === 'WEIGHT_HEIGHT');

    res.json({
      range: { startDate, endDate },
      summary: {
        totalVitals: vitals.length,
        avgSystolic: avg(bp.map((v) => Number(v.systolic)).filter((n) => !Number.isNaN(n))),
        avgDiastolic: avg(bp.map((v) => Number(v.diastolic)).filter((n) => !Number.isNaN(n))),
        avgHeartRate: avg(hr.map((v) => Number(v.heartRate)).filter((n) => !Number.isNaN(n))),
        avgTemperatureC: avg(
          temp
            .map((v) =>
              v.tempUnit === 'F' ? ((Number(v.temperature) - 32) * 5) / 9 : Number(v.temperature)
            )
            .filter((n) => !Number.isNaN(n))
        ),
        avgBloodSugar: avg(sugar.map((v) => Number(v.bloodSugar)).filter((n) => !Number.isNaN(n))),
        avgBmi: avg(wh.map((v) => Number(v.bmi)).filter((n) => !Number.isNaN(n))),
        adherenceRate,
        takenCount,
        skippedCount,
        missedCount,
      },
      series: {
        bloodPressure: bp,
        heartRate: hr,
        temperature: temp,
        bloodSugar: sugar,
        weightHeight: wh,
      },
    });
  })
);

// ---------- ADMIN ROUTES (Basic Account Info Only — No Private Health Readings!) ----------
app.get(
  '/api/admin/dashboard',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [
      totalUsersRow,
      activeUsersRow,
      totalVitalRow,
      totalMedRow,
      unreadMsgRow,
      recentRegistrations,
      recentActivities,
    ] = await Promise.all([
      dbGet<{ count: number }>("SELECT COUNT(*) AS count FROM users WHERE role = 'USER'"),
      dbGet<{ count: number }>(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'USER' AND is_active = 1"
      ),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM vital_signs'),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM medications'),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM contact_messages WHERE is_read = 0'),
      dbAll<Record<string, unknown>>(
        "SELECT id, full_name, email, phone, is_active, created_at FROM users WHERE role = 'USER' ORDER BY created_at DESC LIMIT 6"
      ),
      dbAll<Record<string, unknown>>(
        `SELECT a.id, a.action, a.category, a.description, a.created_at, u.full_name AS user_name
         FROM activity_logs a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.category IN ('AUTH', 'ADMIN', 'CONTACT', 'PROFILE')
         ORDER BY a.created_at DESC LIMIT 10`
      ),
    ]);

    res.json({
      totalUsers: Number(totalUsersRow?.count ?? 0),
      activeUsers: Number(activeUsersRow?.count ?? 0),
      totalVitalRecords: Number(totalVitalRow?.count ?? 0),
      totalMedicationRecords: Number(totalMedRow?.count ?? 0),
      unreadMessages: Number(unreadMsgRow?.count ?? 0),
      recentRegistrations: recentRegistrations.map((u) => ({
        id: Number(u.id),
        fullName: u.full_name,
        email: u.email,
        phone: u.phone || '',
        isActive: Boolean(u.is_active),
        createdAt: u.created_at,
      })),
      recentActivities,
    });
  })
);

app.get(
  '/api/admin/users',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';

    let sql = `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at, u.updated_at,
                      (SELECT COUNT(*) FROM vital_signs v WHERE v.user_id = u.id) AS vital_count,
                      (SELECT COUNT(*) FROM medications m WHERE m.user_id = u.id) AS medication_count
               FROM users u
               WHERE u.role = 'USER'`;
    const params: Array<string> = [];

    if (status === 'active') sql += ' AND u.is_active = 1';
    if (status === 'inactive') sql += ' AND u.is_active = 0';
    if (search) {
      sql += ' AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.phone) LIKE ?)';
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern);
    }
    sql += ' ORDER BY u.created_at DESC';

    const rows = await dbAll<Record<string, unknown>>(sql, params);
    res.json({
      users: rows.map((u) => ({
        id: Number(u.id),
        fullName: u.full_name,
        email: u.email,
        phone: u.phone || '',
        role: u.role,
        isActive: Boolean(u.is_active),
        vitalCount: Number(u.vital_count ?? 0),
        medicationCount: Number(u.medication_count ?? 0),
        createdAt: u.created_at,
        updatedAt: u.updated_at,
      })),
    });
  })
);

app.get(
  '/api/admin/users/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const row = await dbGet<Record<string, unknown>>(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at, u.updated_at,
              (SELECT COUNT(*) FROM vital_signs v WHERE v.user_id = u.id) AS vital_count,
              (SELECT COUNT(*) FROM medications m WHERE m.user_id = u.id) AS medication_count,
              (SELECT COUNT(*) FROM medication_reminders r WHERE r.user_id = u.id) AS reminder_count
       FROM users u
       WHERE u.id = ? AND u.role = 'USER'`,
      [id]
    );

    if (!row) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    res.json({
      user: {
        id: Number(row.id),
        fullName: row.full_name,
        email: row.email,
        phone: row.phone || '',
        role: row.role,
        isActive: Boolean(row.is_active),
        vitalCount: Number(row.vital_count ?? 0),
        medicationCount: Number(row.medication_count ?? 0),
        reminderCount: Number(row.reminder_count ?? 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    });
  })
);

app.patch(
  '/api/admin/users/:id/toggle',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const user = await dbGet<{ id: number; full_name: string; is_active: number }>(
      "SELECT id, full_name, is_active FROM users WHERE id = ? AND role = 'USER'",
      [id]
    );

    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextActive = user.is_active ? 0 : 1;
    await dbRun('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?', [
      nextActive,
      nowIso(),
      id,
    ]);
    if (!nextActive) {
      await revokeAllUserSessions(id);
    }
    await logActivity(
      req.authUser!.id,
      'ADMIN',
      nextActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      `${nextActive ? 'Activated' : 'Deactivated'} user account: ${user.full_name}.`
    );
    res.json({ isActive: Boolean(nextActive), message: 'Account status updated.' });
  })
);

app.delete(
  '/api/admin/users/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const user = await dbGet<{ full_name: string }>(
      "SELECT full_name FROM users WHERE id = ? AND role = 'USER'",
      [id]
    );
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    await revokeAllUserSessions(id);
    await dbRun("DELETE FROM users WHERE id = ? AND role = 'USER'", [id]);
    await logActivity(
      req.authUser!.id,
      'ADMIN',
      'USER_DELETED',
      `Deleted user account: ${user.full_name}.`
    );
    res.json({ message: 'User account deleted.' });
  })
);

app.get(
  '/api/admin/messages',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await dbAll<Record<string, unknown>>(
      'SELECT id, name, email, subject, message, is_read, created_at FROM contact_messages ORDER BY created_at DESC'
    );

    res.json({
      messages: rows.map((m) => ({
        id: Number(m.id),
        name: m.name,
        email: m.email,
        subject: m.subject,
        message: m.message,
        isRead: Boolean(m.is_read),
        createdAt: m.created_at,
      })),
    });
  })
);

app.patch(
  '/api/admin/messages/:id/read',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid message ID.' });
      return;
    }
    const info = await dbRun('UPDATE contact_messages SET is_read = 1 WHERE id = ?', [id]);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    res.json({ message: 'Message marked as read.' });
  })
);

app.delete(
  '/api/admin/messages/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = parseIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid message ID.' });
      return;
    }
    const info = await dbRun('DELETE FROM contact_messages WHERE id = ?', [id]);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    res.json({ message: 'Message deleted.' });
  })
);

app.get(
  '/api/admin/reports',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [
      registrationsByMonthRaw,
      vitalsByTypeRaw,
      medicationsByCategoryRaw,
      usersRow,
      activeUsersRow,
      vitalsRow,
      medsRow,
      remindersRow,
      messagesRow,
    ] = await Promise.all([
      dbAll<{ month: string; count: number }>(
        `SELECT substr(created_at, 1, 7) AS month, COUNT(*) AS count
         FROM users
         WHERE role = 'USER'
         GROUP BY substr(created_at, 1, 7)
         ORDER BY month ASC
         LIMIT 12`
      ),
      dbAll<{ type: string; count: number }>(
        'SELECT type, COUNT(*) AS count FROM vital_signs GROUP BY type ORDER BY count DESC'
      ),
      dbAll<{ category: string; count: number }>(
        'SELECT category, COUNT(*) AS count FROM medications GROUP BY category ORDER BY count DESC LIMIT 8'
      ),
      dbGet<{ count: number }>("SELECT COUNT(*) AS count FROM users WHERE role = 'USER'"),
      dbGet<{ count: number }>(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'USER' AND is_active = 1"
      ),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM vital_signs'),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM medications'),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM medication_reminders'),
      dbGet<{ count: number }>('SELECT COUNT(*) AS count FROM contact_messages'),
    ]);

    res.json({
      totals: {
        users: Number(usersRow?.count ?? 0),
        activeUsers: Number(activeUsersRow?.count ?? 0),
        vitals: Number(vitalsRow?.count ?? 0),
        medications: Number(medsRow?.count ?? 0),
        reminders: Number(remindersRow?.count ?? 0),
        messages: Number(messagesRow?.count ?? 0),
      },
      registrationsByMonth: registrationsByMonthRaw.map((r) => ({
        month: r.month,
        count: Number(r.count),
      })),
      vitalsByType: vitalsByTypeRaw.map((r) => ({
        type: r.type,
        count: Number(r.count),
      })),
      medicationsByCategory: medicationsByCategoryRaw.map((r) => ({
        category: r.category,
        count: Number(r.count),
      })),
    });
  })
);

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler (never expose stack traces or DB credentials)
app.use((err: Error & { code?: string; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  if (err?.code === 'ER_DUP_ENTRY' || err?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    res.status(400).json({ error: 'Referenced record does not exist.' });
    return;
  }
  console.error('Server error:', err?.message || 'Unknown error');
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT) || 3000;

  // Test and initialize database connection (MySQL via config/db.js, or SQLite preview fallback)
  const driver = await initDatabase();
  await syncEnvAdmin();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(
      `Health Diary Tracker server running on http://0.0.0.0:${port} (database: ${driver})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err instanceof Error ? err.message : err);
  process.exit(1);
});

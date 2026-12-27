import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { isMysqlConfigured, pool, testConnection } from '../config/db.js';

export type DbDriver = 'mysql' | 'sqlite';

export type SqlParam = string | number | null | undefined;

const EXPECTED_TABLES = [
  'users',
  'user_profiles',
  'vital_signs',
  'medications',
  'medication_reminders',
  'medication_history',
  'contact_messages',
  'password_reset_tokens',
  'activity_logs',
];

let activeDriver: DbDriver = 'sqlite';
let sqliteDb: DatabaseSync | null = null;

function initSqliteFallback(): void {
  const defaultDbDir = path.resolve(process.cwd(), 'data');
  const dbPath = process.env.DATABASE_PATH
    ? path.resolve(process.env.DATABASE_PATH)
    : path.join(defaultDbDir, 'health_diary_tracker.sqlite');

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('USER', 'ADMIN')) DEFAULT 'USER',
      is_active INTEGER NOT NULL DEFAULT 1,
      accepted_terms INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      date_of_birth TEXT,
      gender TEXT DEFAULT '',
      height_cm REAL,
      weight_kg REAL,
      blood_group TEXT DEFAULT '',
      address TEXT DEFAULT '',
      profile_photo_url TEXT,
      email_notifications INTEGER NOT NULL DEFAULT 1,
      browser_notifications INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS vital_signs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('BLOOD_PRESSURE', 'HEART_RATE', 'TEMPERATURE', 'BLOOD_SUGAR', 'WEIGHT_HEIGHT')),
      systolic INTEGER,
      diastolic INTEGER,
      heart_rate INTEGER,
      temperature REAL,
      temp_unit TEXT CHECK (temp_unit IN ('C', 'F')) DEFAULT 'C',
      blood_sugar REAL,
      sugar_unit TEXT CHECK (sugar_unit IN ('mg/dL', 'mmol/L')) DEFAULT 'mg/dL',
      sugar_type TEXT CHECK (sugar_type IN ('FASTING', 'POST_MEAL', 'RANDOM')),
      weight_kg REAL,
      height_cm REAL,
      bmi REAL,
      notes TEXT DEFAULT '',
      measured_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      dosage TEXT NOT NULL,
      dosage_unit TEXT NOT NULL DEFAULT 'mg',
      frequency TEXT NOT NULL DEFAULT 'Once daily',
      timing TEXT NOT NULL DEFAULT 'Morning',
      start_date TEXT NOT NULL,
      end_date TEXT,
      instructions TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medication_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      medication_id INTEGER NOT NULL,
      reminder_time TEXT NOT NULL,
      days_label TEXT NOT NULL DEFAULT 'Daily',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (medication_id, reminder_time),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS medication_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      medication_id INTEGER NOT NULL,
      reminder_id INTEGER,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('TAKEN', 'SKIPPED', 'MISSED')),
      notes TEXT DEFAULT '',
      recorded_at TEXT NOT NULL,
      UNIQUE (reminder_id, scheduled_date),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (medication_id) REFERENCES medications(id) ON DELETE CASCADE,
      FOREIGN KEY (reminder_id) REFERENCES medication_reminders(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_vitals_user_measured ON vital_signs(user_id, measured_at DESC);
    CREATE INDEX IF NOT EXISTS idx_meds_user_active ON medications(user_id, is_active);
    CREATE INDEX IF NOT EXISTS idx_reminders_user ON medication_reminders(user_id, is_enabled);
    CREATE INDEX IF NOT EXISTS idx_med_history_user_date ON medication_history(user_id, scheduled_date DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_user_created ON activity_logs(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_token ON user_sessions(token_hash);
  `);
}

function getSqlite(): DatabaseSync {
  if (!sqliteDb) {
    throw new Error('SQLite preview database is not initialized.');
  }
  return sqliteDb;
}

/**
 * Initializes the database connection.
 * - Uses existing MySQL database via config/db.js when configured and reachable.
 * - Never creates, alters, or duplicates tables inside MySQL.
 * - Falls back to the local SQLite preview file when MySQL is unavailable,
 *   unless DB_DRIVER=mysql is explicitly set (strict mode).
 */
export async function initDatabase(): Promise<DbDriver> {
  const strictMysql = process.env.DB_DRIVER?.trim().toLowerCase() === 'mysql';

  if (isMysqlConfigured()) {
    const status = await testConnection();
    if (status.ok && pool) {
      activeDriver = 'mysql';

      // Verify existing schema without modifying or creating any tables
      const [rows] = await pool.query('SHOW TABLES');
      const existing = new Set(
        (rows as Array<Record<string, string>>).map((r) => String(Object.values(r)[0]).toLowerCase())
      );
      const missing = EXPECTED_TABLES.filter((t) => !existing.has(t));
      if (missing.length > 0) {
        console.warn(
          `[MySQL] Warning: Missing expected table(s): ${missing.join(', ')}. Run database/health_diary_tracker.sql in MySQL Workbench.`
        );
      } else {
        console.log(`[MySQL] Verified all ${EXPECTED_TABLES.length} existing tables.`);
      }
      return 'mysql';
    }

    if (strictMysql) {
      throw new Error(`Strict MySQL mode (DB_DRIVER=mysql) failed to connect: ${status.reason}`);
    }

    console.warn(
      `[Database] Falling back to local SQLite preview database because MySQL was unreachable (${status.reason}).`
    );
  } else if (strictMysql) {
    throw new Error(
      'DB_DRIVER=mysql requires DB_HOST, DB_USER, and DB_NAME in .env (plus DB_PASSWORD if your MySQL user requires one).'
    );
  } else {
    console.info(
      '[Database] MySQL env vars not set — running on local SQLite preview database.'
    );
  }

  activeDriver = 'sqlite';
  initSqliteFallback();
  return 'sqlite';
}

export function getActiveDriver(): DbDriver {
  return activeDriver;
}

export function isUsingMysql(): boolean {
  return activeDriver === 'mysql';
}

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  driver: DbDriver;
  selectOneOk: boolean;
  mysqlConfigured: boolean;
  mysqlConnected: boolean;
  error?: string;
}> {
  const mysqlConfigured = isMysqlConfigured();
  if (activeDriver === 'mysql') {
    if (!pool) {
      return {
        ok: false,
        driver: 'mysql',
        selectOneOk: false,
        mysqlConfigured,
        mysqlConnected: false,
        error: 'MySQL connection pool is not initialized.',
      };
    }
    try {
      const [rows] = await pool.query('SELECT 1 AS ok');
      const okVal = Number((rows as Array<{ ok?: number }>)[0]?.ok) === 1;
      return {
        ok: okVal,
        driver: 'mysql',
        selectOneOk: okVal,
        mysqlConfigured: true,
        mysqlConnected: okVal,
      };
    } catch (err) {
      return {
        ok: false,
        driver: 'mysql',
        selectOneOk: false,
        mysqlConfigured: true,
        mysqlConnected: false,
        error: err instanceof Error ? err.message : 'MySQL SELECT 1 failed.',
      };
    }
  }

  // Active driver is SQLite fallback
  try {
    const row = getSqlite().prepare('SELECT 1 AS ok').get() as { ok?: number } | undefined;
    const selectOneOk = Number(row?.ok) === 1;
    return {
      ok: selectOneOk,
      driver: 'sqlite',
      selectOneOk,
      mysqlConfigured,
      mysqlConnected: false,
      error: mysqlConfigured
        ? 'MySQL is configured but unreachable; running on SQLite fallback.'
        : 'MySQL environment variables (DB_HOST, DB_USER, DB_NAME) are not set; running on local SQLite preview fallback.',
    };
  } catch (err) {
    return {
      ok: false,
      driver: 'sqlite',
      selectOneOk: false,
      mysqlConfigured,
      mysqlConnected: false,
      error: err instanceof Error ? err.message : 'Database SELECT 1 failed.',
    };
  }
}

function normalizeParams(params: SqlParam[]): Array<string | number | null> {
  return params.map((p) => (p === undefined ? null : p));
}

export async function dbAll<T = Record<string, unknown>>(
  sql: string,
  params: SqlParam[] = []
): Promise<T[]> {
  const safeParams = normalizeParams(params);
  if (activeDriver === 'mysql') {
    if (!pool) throw new Error('MySQL pool unavailable.');
    const [rows] = await pool.execute(sql, safeParams);
    return rows as T[];
  }
  return getSqlite().prepare(sql).all(...safeParams) as T[];
}

export async function dbGet<T = Record<string, unknown>>(
  sql: string,
  params: SqlParam[] = []
): Promise<T | undefined> {
  const rows = await dbAll<T>(sql, params);
  return rows[0];
}

export async function dbRun(
  sql: string,
  params: SqlParam[] = []
): Promise<{ insertId: number; changes: number }> {
  const safeParams = normalizeParams(params);
  if (activeDriver === 'mysql') {
    if (!pool) throw new Error('MySQL pool unavailable.');
    const [result] = await pool.execute(sql, safeParams);
    const header = result as { insertId?: number; affectedRows?: number };
    return {
      insertId: Number(header.insertId ?? 0),
      changes: Number(header.affectedRows ?? 0),
    };
  }
  const info = getSqlite().prepare(sql).run(...safeParams);
  return {
    insertId: Number(info.lastInsertRowid ?? 0),
    changes: Number(info.changes ?? 0),
  };
}

/**
 * Portable INSERT IGNORE helper (INSERT IGNORE for MySQL, INSERT OR IGNORE for SQLite).
 */
export async function dbInsertIgnore(
  sqlBodyAfterInsert: string,
  params: SqlParam[] = []
): Promise<{ insertId: number; changes: number }> {
  const keyword = activeDriver === 'mysql' ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
  return dbRun(`${keyword} ${sqlBodyAfterInsert}`, params);
}

/**
 * Formats ISO or datetime-local strings into MySQL-safe DATETIME ('YYYY-MM-DD HH:MM:SS').
 */
export function toSqlDateTime(input?: string | Date | null): string {
  if (!input) {
    return toSqlDateTime(new Date());
  }
  if (input instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${input.getUTCFullYear()}-${pad(input.getUTCMonth() + 1)}-${pad(
      input.getUTCDate()
    )} ${pad(input.getUTCHours())}:${pad(input.getUTCMinutes())}:${pad(input.getUTCSeconds())}`;
  }
  const trimmed = input.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace('T', ' ')}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.replace('T', ' ');
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return toSqlDateTime(parsed);
  }
  return toSqlDateTime(new Date());
}

/**
 * Returns current UTC timestamp string formatted safely for both MySQL and SQLite.
 */
export function nowIso(): string {
  if (activeDriver === 'mysql') {
    return toSqlDateTime(new Date());
  }
  return new Date().toISOString();
}

export function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function logActivity(
  userId: number | null,
  category: string,
  action: string,
  description: string
): Promise<void> {
  await dbRun(
    'INSERT INTO activity_logs (user_id, action, category, description, created_at) VALUES (?, ?, ?, ?, ?)',
    [userId, action.slice(0, 80), category.slice(0, 40), description.slice(0, 400), nowIso()]
  );
}

export function calculateAge(dateOfBirth: string | null | undefined): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
}

export function calculateBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined
): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  return Number((weightKg / (heightM * heightM)).toFixed(1));
}

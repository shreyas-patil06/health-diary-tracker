import 'dotenv/config';
import mysql from 'mysql2/promise';

const DB_HOST = process.env.DB_HOST?.trim() || '';
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = (process.env.DB_USER || process.env.DB_USERNAME || '').trim();
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME?.trim() || '';
const DB_USE_SSL = process.env.DB_USE_SSL === 'true';

/**
 * Returns true when minimum required MySQL environment variables are set.
 * Credentials are read strictly from process.env (.env) and never hardcoded.
 */
export function isMysqlConfigured() {
  return Boolean(DB_HOST && DB_USER && DB_NAME);
}

/**
 * Configured MySQL connection pool using mysql2/promise.
 * dateStrings: true keeps DATE / DATETIME / TIME values as clean strings.
 */
export const pool = isMysqlConfigured()
  ? mysql.createPool({
      host: DB_HOST,
      port: DB_PORT,
      user: DB_USER,
      password: DB_PASSWORD,
      database: DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      connectTimeout: 5000,
      timezone: 'Z',
      dateStrings: true,
      ...(DB_USE_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
    })
  : null;

// Align each pooled MySQL session to UTC so TIMESTAMP columns match UTC ISO strings
// written by the backend (prevents host timezone offsets such as IST +05:30).
if (pool) {
  pool.on('connection', (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });
}

/**
 * Verifies the MySQL connection with SELECT 1 without printing secrets.
 */
export async function testConnection() {
  if (!pool) {
    return {
      ok: false,
      selectOne: false,
      reason: 'MySQL environment variables (DB_HOST, DB_USER, DB_NAME) are not configured.',
    };
  }

  let connection;
  try {
    connection = await pool.getConnection();
    const [rows] = await connection.query('SELECT 1 AS ok');
    const selectOne = Array.isArray(rows) && Number(rows[0]?.ok) === 1;
    console.log(`[MySQL] Connected to database "${DB_NAME}" at ${DB_HOST}:${DB_PORT} (SELECT 1 OK)`);
    return { ok: selectOne, selectOne, database: DB_NAME, host: DB_HOST, port: DB_PORT };
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
    const rawMsg = err instanceof Error ? err.message : String(err);
    let hint = '';
    if (DB_HOST === 'localhost' && rawMsg.includes('ECONNREFUSED')) {
      hint = ' Try DB_HOST=127.0.0.1 in .env and verify MySQL is running.';
    } else if (code === 'ER_ACCESS_DENIED_ERROR') {
      hint = ' Verify DB_USER and DB_PASSWORD in .env match your local MySQL credentials.';
    } else if (code === 'ER_BAD_DB_ERROR') {
      hint = ` Verify database "${DB_NAME}" exists in MySQL Workbench.`;
    }
    const message = `${rawMsg}${hint}`;
    console.error(`[MySQL] Connection failed (${DB_HOST}:${DB_PORT}/${DB_NAME}): ${message}`);
    return { ok: false, selectOne: false, reason: message };
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

/**
 * Gracefully closes the MySQL connection pool.
 */
export async function closePool() {
  if (pool) {
    await pool.end();
  }
}

/**
 * Executes a parameterized prepared SQL query against the MySQL pool.
 */
export async function query(sql, params = []) {
  if (!pool) {
    throw new Error('MySQL connection pool is not configured.');
  }
  const [rows] = await pool.execute(sql, params);
  return rows;
}

import { Pool } from 'pg'

let pool

function readBoolean(value, fallback) {
  if (value === undefined || value === '') return fallback
  if (value === 'true') return true
  if (value === 'false') return false
  throw new Error('Database SSL settings must be "true" or "false".')
}

function readPositiveInteger(value, fallback, setting) {
  if (value === undefined || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${setting} must be a positive integer.`)
  }
  return parsed
}

export function poolOptionsFromEnv(env = process.env) {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be configured before connecting to PostgreSQL.')
  }

  const sslEnabled = readBoolean(env.DATABASE_SSL, env.NODE_ENV === 'production')
  const rejectUnauthorized = readBoolean(env.DATABASE_SSL_REJECT_UNAUTHORIZED, true)
  const sslCa = env.DATABASE_SSL_CA?.trim()

  return {
    connectionString: env.DATABASE_URL,
    ssl: sslEnabled ? {
      rejectUnauthorized,
      ...(sslCa ? { ca: sslCa } : {}),
    } : false,
    max: readPositiveInteger(env.DATABASE_POOL_MAX, 10, 'DATABASE_POOL_MAX'),
    idleTimeoutMillis: readPositiveInteger(env.DATABASE_IDLE_TIMEOUT_MS, 30_000, 'DATABASE_IDLE_TIMEOUT_MS'),
    connectionTimeoutMillis: readPositiveInteger(
      env.DATABASE_CONNECTION_TIMEOUT_MS,
      5_000,
      'DATABASE_CONNECTION_TIMEOUT_MS',
    ),
  }
}

export function getPool() {
  if (!pool) {
    pool = new Pool(poolOptionsFromEnv())
    pool.on('error', () => {
      if (process.env.NODE_ENV !== 'production') console.error('Unexpected PostgreSQL pool error.')
    })
  }
  return pool
}

export const database = {
  query(text, values) {
    return getPool().query(text, values)
  },
  connect() {
    return getPool().connect()
  },
}

export async function checkDatabase(client = database) {
  await client.query('SELECT 1')
  return true
}

export async function closeDatabase() {
  if (!pool) return
  const currentPool = pool
  pool = undefined
  await currentPool.end()
}

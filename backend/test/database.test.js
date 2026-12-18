import test from 'node:test'
import assert from 'node:assert/strict'
import { checkDatabase, poolOptionsFromEnv } from '../src/config/db.js'

test('database pool requires a URL and configures verified SSL by default in production', () => {
  assert.throws(() => poolOptionsFromEnv({}), /DATABASE_URL/)

  const options = poolOptionsFromEnv({
    DATABASE_URL: 'postgresql://user:password@localhost/menu_cloud',
    NODE_ENV: 'production',
  })

  assert.deepEqual(options.ssl, { rejectUnauthorized: true })
  assert.equal(options.connectionString, 'postgresql://user:password@localhost/menu_cloud')
  assert.equal(options.connectionTimeoutMillis, 5000)
})

test('database SSL can be explicitly disabled for local development', () => {
  const options = poolOptionsFromEnv({
    DATABASE_URL: 'postgresql://localhost/menu_cloud',
    NODE_ENV: 'production',
    DATABASE_SSL: 'false',
  })

  assert.equal(options.ssl, false)
})

test('database SSL can use an inline RDS CA certificate', () => {
  const ca = '-----BEGIN CERTIFICATE-----\nTEST-RDS-CA\n-----END CERTIFICATE-----'
  const options = poolOptionsFromEnv({
    DATABASE_URL: 'postgresql://database.example/menu_cloud',
    NODE_ENV: 'production',
    DATABASE_SSL_CA: ca,
  })

  assert.deepEqual(options.ssl, { rejectUnauthorized: true, ca })
})

test('database pool rejects invalid SSL and connection pool settings', () => {
  assert.throws(() => poolOptionsFromEnv({
    DATABASE_URL: 'postgresql://localhost/menu_cloud',
    DATABASE_SSL: 'sometimes',
  }), /SSL settings/)
  assert.throws(() => poolOptionsFromEnv({
    DATABASE_URL: 'postgresql://localhost/menu_cloud',
    DATABASE_POOL_MAX: '0',
  }), /DATABASE_POOL_MAX/)
})

test('database health check executes a lightweight query', async () => {
  const queries = []
  const client = {
    async query(sql) {
      queries.push(sql)
      return { rows: [{ '?column?': 1 }] }
    },
  }

  assert.equal(await checkDatabase(client), true)
  assert.deepEqual(queries, ['SELECT 1'])
})

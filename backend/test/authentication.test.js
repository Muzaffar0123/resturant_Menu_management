import test from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'

const jwtSecret = 'test-secret-with-more-than-thirty-two-bytes'
const admin = {
  id: '42',
  email: 'admin@example.test',
  password: 'a sufficiently long password',
}
process.env.JWT_SECRET = jwtSecret

function signToken({ expiresIn = '1h', tokenVersion = 0 } = {}) {
  return jwt.sign(
    { email: admin.email, tokenVersion },
    jwtSecret,
    {
      subject: admin.id,
      expiresIn,
      issuer: 'menu-cloud',
      audience: 'menu-cloud-admin',
      algorithm: 'HS256',
    },
  )
}

function createAuthDatabase() {
  const state = { tokenVersion: 0 }
  const passwordHashPromise = bcrypt.hash(admin.password, 4)
  const calls = []

  return {
    state,
    calls,
    async query(sql, values = []) {
      calls.push({ sql, values })

      if (/FROM admins\s+WHERE id = \$1/i.test(sql)) {
        if (values[0] !== admin.id) return { rows: [] }
        return {
          rows: [{
            id: admin.id,
            email: admin.email,
            is_active: true,
            display_name: 'System Administrator',
            phone: '',
            role: 'Administrator',
            last_login_at: null,
            auth_token_version: state.tokenVersion,
          }],
        }
      }

      if (/FROM admins\s+WHERE lower\(email\) = lower\(\$1\)/i.test(sql)) {
        if (values[0].toLowerCase() !== admin.email) return { rows: [] }
        return {
          rows: [{
            id: admin.id,
            email: admin.email,
            password_hash: await passwordHashPromise,
            is_active: true,
            display_name: 'System Administrator',
            phone: '',
            role: 'Administrator',
            auth_token_version: state.tokenVersion,
          }],
        }
      }

      if (/UPDATE admins\s+SET auth_token_version/i.test(sql)) {
        state.tokenVersion += 1
        return { rowCount: 1, rows: [] }
      }

      if (/FROM restaurants/i.test(sql)) {
        return {
          rows: [{
            total: 0,
            active: 0,
            inactive: 0,
            activeRestaurants: 0,
            inactiveRestaurants: 0,
            totalMenus: 0,
            withMenus: 0,
            recentMenuUpdates: [],
          }],
        }
      }

      return { rows: [] }
    },
  }
}

async function listen(t, database) {
  const app = createApp({ db: database })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  }))
  const address = server.address()
  return `http://127.0.0.1:${address.port}`
}

function cookieFrom(response) {
  const setCookie = response.headers.get('set-cookie')
  assert.ok(setCookie, 'login should set an authentication cookie')
  return setCookie.split(';')[0]
}

async function login(baseUrl, password = admin.password, email = admin.email) {
  return fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
}

test('valid credentials issue a scoped, expiring HttpOnly cookie without returning a token', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const response = await login(baseUrl, admin.password, ' ADMIN@example.test ')
  const cookie = response.headers.get('set-cookie')

  assert.equal(response.status, 200)
  assert.match(cookie, /HttpOnly/i)
  assert.match(cookie, /SameSite=Lax/i)
  assert.match(cookie, /Max-Age=28800/i)
  assert.match(cookie, /Path=\//i)
  assert.equal(/;\s*Secure/i.test(cookie), false)
  const token = decodeURIComponent(cookie.match(/^admin_token=([^;]+)/)[1])
  const claims = jwt.verify(token, jwtSecret, {
    algorithms: ['HS256'],
    issuer: 'menu-cloud',
    audience: 'menu-cloud-admin',
  })
  assert.equal(claims.sub, admin.id)
  assert.equal(claims.tokenVersion, 0)
  assert.ok(claims.exp > claims.iat)
  const body = await response.json()
  assert.deepEqual(body, {
    id: admin.id,
    email: admin.email,
    displayName: 'System Administrator',
    phone: '',
    role: 'Administrator',
  })
  assert.equal(JSON.stringify(body).includes('password_hash'), false)
  assert.equal(JSON.stringify(body).includes('token'), false)
})

test('incorrect password and unknown administrator return the same generic response', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const wrongPassword = await login(baseUrl, 'incorrect password')
  const unknownEmail = await login(baseUrl, 'incorrect password', 'unknown@example.test')

  assert.equal(wrongPassword.status, 401)
  assert.deepEqual(await wrongPassword.json(), { error: 'Invalid credentials.' })
  assert.equal(unknownEmail.status, 401)
  assert.deepEqual(await unknownEmail.json(), { error: 'Invalid credentials.' })
})

test('malformed login input is rejected without querying administrators', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: 'password' }),
  })

  assert.equal(response.status, 400)
  assert.equal(database.calls.length, 0)
})

test('production login cookies include the Secure attribute', async (t) => {
  const previousEnvironment = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  t.after(() => {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousEnvironment
  })
  const baseUrl = await listen(t, createAuthDatabase())

  const response = await login(baseUrl)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /;\s*Secure/i)
})

test('COOKIE_SECURE can enable Secure cookies outside production', async (t) => {
  const previousEnvironment = process.env.NODE_ENV
  const previousCookieSecure = process.env.COOKIE_SECURE
  process.env.NODE_ENV = 'test'
  process.env.COOKIE_SECURE = 'true'
  t.after(() => {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousEnvironment
    if (previousCookieSecure === undefined) delete process.env.COOKIE_SECURE
    else process.env.COOKIE_SECURE = previousCookieSecure
  })
  const baseUrl = await listen(t, createAuthDatabase())

  const response = await login(baseUrl)

  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /;\s*Secure/i)
})

test('protected dashboard rejects missing and expired tokens, and accepts a valid token', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const anonymous = await fetch(`${baseUrl}/api/stats`)
  assert.equal(anonymous.status, 401)

  const expired = await fetch(`${baseUrl}/api/stats`, {
    headers: { Cookie: `admin_token=${signToken({ expiresIn: -1 })}` },
  })
  assert.equal(expired.status, 401)

  const authenticated = await fetch(`${baseUrl}/api/stats`, {
    headers: { Cookie: `admin_token=${signToken()}` },
  })
  assert.equal(authenticated.status, 200)
  assert.deepEqual(await authenticated.json(), {
    total: 0,
    active: 0,
    inactive: 0,
    activeRestaurants: 0,
    inactiveRestaurants: 0,
    activeSubscriptions: 0,
    inactiveSubscriptions: 0,
    restaurantsWithActiveMenu: 0,
    totalMenus: 0,
    withMenus: 0,
    recentMenuUpdates: [],
  })
})

test('logout revokes the active token and clears the browser cookie', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const loginResponse = await login(baseUrl)
  assert.equal(loginResponse.status, 200)
  const cookie = cookieFrom(loginResponse)

  const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  })
  assert.equal(logoutResponse.status, 200)
  assert.deepEqual(await logoutResponse.json(), { message: 'Logged out.' })
  assert.match(logoutResponse.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i)

  const afterLogout = await fetch(`${baseUrl}/api/stats`, {
    headers: { Cookie: cookie },
  })
  assert.equal(afterLogout.status, 401)
})

test('logout clears an expired cookie without accepting it as an authenticated session', async (t) => {
  const baseUrl = await listen(t, createAuthDatabase())

  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: `admin_token=${signToken({ expiresIn: -1 })}` },
  })

  assert.equal(response.status, 200)
  assert.match(response.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/i)
})

test('login rate limiter blocks requests beyond its configured threshold', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)
  const responses = []

  for (let attempt = 0; attempt < 11; attempt += 1) {
    responses.push(await login(baseUrl, 'invalid password', 'unknown@example.test'))
  }

  assert.equal(responses.slice(0, 10).every((response) => response.status === 401), true)
  assert.equal(responses[10].status, 429)
  assert.deepEqual(await responses[10].json(), {
    error: 'Too many login attempts. Please try again later.',
  })
})

test('unknown API routes remain protected by the global auth boundary', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const response = await fetch(`${baseUrl}/api/unknown-resource`, {
    headers: { 'Content-Type': 'application/json' },
  })

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'Authentication required.' })
})

test('public display SSE remains accessible without an administrator token', async (t) => {
  const database = createAuthDatabase()
  const baseUrl = await listen(t, database)

  const response = await fetch(`${baseUrl}/api/display/REST991/stream`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/event-stream/)
  const reader = response.body.getReader()
  const { value } = await reader.read()
  assert.match(new TextDecoder().decode(value), /event: connected/)
  await reader.cancel()
})

test('credentialed CORS response allows the configured frontend origin', async (t) => {
  const previousOrigin = process.env.CORS_ORIGIN
  process.env.CORS_ORIGIN = 'http://localhost:5173'
  t.after(() => {
    if (previousOrigin === undefined) delete process.env.CORS_ORIGIN
    else process.env.CORS_ORIGIN = previousOrigin
  })
  const baseUrl = await listen(t, createAuthDatabase())

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  })

  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true')
})

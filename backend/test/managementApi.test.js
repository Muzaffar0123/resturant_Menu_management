import test from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'

const jwtSecret = 'test-secret-that-is-long-enough-for-the-authentication-tests'
process.env.JWT_SECRET = jwtSecret

function createDatabase(handler = async () => ({ rows: [] })) {
  const calls = []
  return {
    calls,
    async connect() {
      return {
        async query(sql, values = []) {
          if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] }
          calls.push({ sql, values })
          return handler(sql, values, calls.length)
        },
        release() {},
      }
    },
    async query(sql, values = []) {
      calls.push({ sql, values })
      if (/FROM admins\s+WHERE id = \$1/i.test(sql)) {
        return {
          rows: [{
            id: values[0],
            email: 'admin@example.test',
            is_active: true,
            display_name: 'System Administrator',
            phone: '',
            role: 'Administrator',
            last_login_at: null,
            auth_token_version: 0,
          }],
        }
      }
      if (/INSERT INTO activity_logs/i.test(sql)) {
        return { rowCount: 1, rows: [{ id: '1' }] }
      }
      return handler(sql, values, calls.length)
    },
  }
}

function adminCookie() {
  const token = jwt.sign(
    { email: 'admin@example.test', tokenVersion: 0 },
    jwtSecret,
    {
      subject: '7',
      expiresIn: '1h',
      issuer: 'menu-cloud',
      audience: 'menu-cloud-admin',
      algorithm: 'HS256',
    },
  )
  return `admin_token=${token}`
}

function restaurantDetails(name, overrides = {}) {
  return {
    name,
    contact_phone: '03001234567',
    contact_email: 'garden@example.test',
    address: '1 Garden Road',
    ...overrides,
  }
}

async function listen(t, app) {
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
  }))
  const address = server.address()
  return `http://127.0.0.1:${address.port}`
}

test('restaurant management routes reject unauthorized requests before querying the database', async (t) => {
  const database = createDatabase()
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants`)
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'Authentication required.' })
  assert.equal(database.calls.length, 0)
})

test('restaurant creation delegates code generation to the PostgreSQL sequence', async (t) => {
  const database = createDatabase(async (sql, values) => {
    assert.match(sql, /nextval\('restaurant_code_seq'\)/)
    assert.match(sql, /LPAD\(value::text, GREATEST\(3, length\(value::text\)\), '0'\)/)
    assert.deepEqual(values, [
      'The Garden Kitchen',
      'Fresh local food',
      '1 Garden Road',
      '03001234567',
      'garden@example.test',
      'active',
    ])
    return {
      rows: [{
        id: '1',
        code: 'REST001',
        restaurant_code: 'REST001',
        name: 'The Garden Kitchen',
        restaurant_name: 'The Garden Kitchen',
        description: 'Fresh local food',
        subscription_status: 'active',
      }],
    }
  })
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
    body: JSON.stringify(restaurantDetails('  The Garden Kitchen ', { description: 'Fresh local food', contact_email: 'Garden@Example.Test' })),
  })

  assert.equal(response.status, 201)
  assert.equal((await response.json()).code, 'REST001')
  assert.equal(database.calls.filter(({ sql }) => /nextval/.test(sql)).length, 1)
})

test('two creates receive REST001 and REST002 in sequence order', async (t) => {
  let nextCode = 1
  const database = createDatabase(async (sql) => {
    if (/nextval\('restaurant_code_seq'\)/.test(sql)) {
      const code = `REST${String(nextCode).padStart(3, '0')}`
      nextCode += 1
      return {
        rows: [{ id: String(nextCode - 1), code, restaurant_code: code, subscription_status: 'active' }],
      }
    }
    return { rows: [] }
  })
  const baseUrl = await listen(t, createApp({ db: database }))

  const first = await fetch(`${baseUrl}/api/restaurants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
    body: JSON.stringify(restaurantDetails('First Restaurant')),
  })
  const second = await fetch(`${baseUrl}/api/restaurants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
    body: JSON.stringify(restaurantDetails('Second Restaurant', {
      contact_phone: '03001234568',
      contact_email: 'second@example.test',
    })),
  })

  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  assert.equal((await first.json()).code, 'REST001')
  assert.equal((await second.json()).code, 'REST002')
})

test('duplicate restaurant names, emails, and phones return useful safe conflicts', async (t) => {
  const conflicts = [
    ['restaurants_name_unique', 'A restaurant with this name already exists.'],
    ['restaurants_contact_email_unique', 'This contact email is already assigned to another restaurant.'],
    ['restaurants_contact_phone_unique', 'This contact phone number is already assigned to another restaurant.'],
  ]

  for (const [constraint, message] of conflicts) {
    const database = createDatabase(async () => {
      const error = new Error('private database constraint details')
      error.code = '23505'
      error.constraint = constraint
      throw error
    })
    const baseUrl = await listen(t, createApp({ db: database }))
    const response = await fetch(`${baseUrl}/api/restaurants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
      body: JSON.stringify(restaurantDetails('Duplicate request')),
    })

    assert.equal(response.status, 409)
    assert.deepEqual(await response.json(), { error: message })
  }
})

test('invalid restaurant input returns 400 without reaching PostgreSQL', async (t) => {
  const database = createDatabase()
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
    body: JSON.stringify({ name: '   ', extra: 'unexpected' }),
  })

  assert.equal(response.status, 400)
  assert.equal(database.calls.some(({ sql }) => /INSERT INTO restaurants/i.test(sql)), false)
})

test('restaurant creation requires a valid name, 11-digit phone, email, and address', async (t) => {
  const database = createDatabase()
  const baseUrl = await listen(t, createApp({ db: database }))
  const invalidDetails = [
    { ...restaurantDetails('Missing phone'), contact_phone: undefined },
    restaurantDetails('Short phone', { contact_phone: '1234567890' }),
    restaurantDetails('Phone with letters', { contact_phone: '0300123abcd' }),
    restaurantDetails('Phone with symbols', { contact_phone: '+92300123456' }),
    { ...restaurantDetails('Missing email'), contact_email: undefined },
    restaurantDetails('Invalid email', { contact_email: 'not-an-email' }),
    { ...restaurantDetails('Missing address'), address: undefined },
    restaurantDetails('Blank address', { address: '  ' }),
    { ...restaurantDetails('Missing name'), name: undefined },
  ]

  for (const details of invalidDetails) {
    const response = await fetch(`${baseUrl}/api/restaurants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
      body: JSON.stringify(details),
    })
    assert.equal(response.status, 400, JSON.stringify(details))
  }
  assert.equal(database.calls.some(({ sql }) => /INSERT INTO restaurants/i.test(sql)), false)
})

test('restaurant list and detail retrieval return database rows', async (t) => {
  const row = {
    id: '4',
    code: 'REST004',
    restaurant_code: 'REST004',
    name: 'Harbor Cafe',
    restaurant_name: 'Harbor Cafe',
    subscription_status: 'active',
    menu_id: null,
    uploaded_at: null,
  }
  const database = createDatabase(async (_sql, values) => ({
    rows: values.length ? [row] : [row],
  }))
  const baseUrl = await listen(t, createApp({ db: database }))
  const headers = { Cookie: adminCookie() }

  const listResponse = await fetch(`${baseUrl}/api/restaurants`, { headers })
  assert.equal(listResponse.status, 200)
  assert.deepEqual(await listResponse.json(), [row])

  const detailResponse = await fetch(`${baseUrl}/api/restaurants/REST004`, { headers })
  assert.equal(detailResponse.status, 200)
  assert.equal((await detailResponse.json()).name, 'Harbor Cafe')
  const detailQuery = database.calls.find(({ sql }) => /WHERE r\.restaurant_code = \$1/.test(sql))
  assert.deepEqual(detailQuery.values, ['REST004'])
})

test('restaurant list accepts search, subscription filter, and sort parameters', async (t) => {
  const database = createDatabase(async (sql, values) => {
    if (/FROM restaurants r/i.test(sql) && /ILIKE/.test(sql)) {
      assert.deepEqual(values.slice(0, 2), ['%garden%', 'active'])
      assert.match(sql, /ORDER BY r\.restaurant_name ASC, r\.id ASC/)
      return { rows: [{ code: 'REST001', name: 'Garden Cafe', subscription_status: 'active' }] }
    }
    return { rows: [] }
  })
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants?search=garden&subscription=active&sort=name_asc`, {
    headers: { Cookie: adminCookie() },
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json())[0].code, 'REST001')
})

test('restaurant updates use fixed column mappings and parameterized values', async (t) => {
  const updated = {
    code: 'REST008',
    restaurant_code: 'REST008',
    name: 'Updated Bistro',
    restaurant_name: 'Updated Bistro',
    description: 'Updated description',
    subscription_status: 'inactive',
  }
  const database = createDatabase(async (sql, values) => {
    assert.match(sql, /restaurant_name = \$1/)
    assert.match(sql, /description = \$2/)
    assert.match(sql, /subscription_status = \$3/)
    assert.match(sql, /WHERE restaurant_code = \$4/)
    assert.deepEqual(values, ['Updated Bistro', 'Updated description', 'inactive', 'REST008'])
    return { rows: [updated] }
  })
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants/REST008`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: adminCookie() },
    body: JSON.stringify({
      name: 'Updated Bistro',
      description: 'Updated description',
      subscription_status: 'inactive',
    }),
  })

  assert.equal(response.status, 200)
  assert.equal((await response.json()).subscription_status, 'inactive')
})

test('restaurant deletion returns a confirmation and restaurant code', async (t) => {
  const database = createDatabase(async () => ({ rows: [{ code: 'REST009' }] }))
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/restaurants/REST009`, {
    method: 'DELETE',
    headers: { Cookie: adminCookie() },
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    message: 'Restaurant deleted.',
    code: 'REST009',
  })
  const deleteQuery = database.calls.find(({ sql }) => /DELETE FROM restaurants/i.test(sql))
  assert.deepEqual(deleteQuery.values, ['REST009'])
})

test('dashboard statistics and recent menu updates come from the database', async (t) => {
  const database = createDatabase(async () => ({
    rows: [{
      total: 4,
      active: 3,
      inactive: 1,
      activeRestaurants: 3,
      inactiveRestaurants: 1,
      totalMenus: 5,
      withActiveMenus: 2,
      withMenus: 2,
      recentMenuUpdates: [{
        code: 'REST001',
        name: 'The Garden Kitchen',
        uploaded_at: '2026-12-01T10:00:00.000Z',
      }],
    }],
  }))
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/stats`, {
    headers: { Cookie: adminCookie() },
  })

  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    total: 4,
    active: 3,
    inactive: 1,
    activeRestaurants: 3,
    inactiveRestaurants: 1,
    activeSubscriptions: 3,
    inactiveSubscriptions: 1,
    restaurantsWithActiveMenu: 2,
    totalMenus: 5,
    withMenus: 2,
    recentMenuUpdates: [{
      code: 'REST001',
      name: 'The Garden Kitchen',
      uploaded_at: '2026-12-01T10:00:00.000Z',
    }],
  })
  const statisticsQuery = database.calls.find(({ sql }) => /FROM menus/.test(sql))
  assert.ok(statisticsQuery)
})

test('/health checks database connectivity and returns 503 JSON when unavailable', async (t) => {
  const available = createDatabase(async () => ({ rows: [{ '?column?': 1 }] }))
  const availableUrl = await listen(t, createApp({ db: available }))
  const availableResponse = await fetch(`${availableUrl}/health`)
  assert.equal(availableResponse.status, 200)
  assert.deepEqual(await availableResponse.json(), {
    status: 'ok',
    database: 'available',
    storage: 'available',
  })

  const unavailable = createDatabase(async () => {
    throw new Error('database unavailable')
  })
  const unavailableUrl = await listen(t, createApp({ db: unavailable }))
  const unavailableResponse = await fetch(`${unavailableUrl}/health`)
  assert.equal(unavailableResponse.status, 503)
  assert.deepEqual(await unavailableResponse.json(), {
    status: 'error',
    database: 'unavailable',
    storage: 'available',
  })

  const unavailableStorage = {
    async upload() {},
    async delete() {},
    async resolveUrl() {},
    async checkHealth() { throw new Error('storage unavailable') },
  }
  const storageUrl = await listen(t, createApp({ db: available, menuStorage: unavailableStorage }))
  const storageResponse = await fetch(`${storageUrl}/health`)
  assert.equal(storageResponse.status, 503)
  assert.deepEqual(await storageResponse.json(), {
    status: 'error',
    database: 'available',
    storage: 'unavailable',
  })
})

test('dashboard stats endpoint returns database totals and five recent updates', async (t) => {
  const database = createDatabase(async (sql) => {
    if (/COUNT\(\*\)::int AS total/i.test(sql)) {
      return { rows: [{
        total: 8,
        activeRestaurants: 6,
        inactiveRestaurants: 2,
        active: 5,
        inactive: 3,
        totalMenus: 12,
        withActiveMenus: 7,
        withMenus: 7,
        recentMenuUpdates: [{ code: 'REST001', name: 'One', uploaded_at: '2026-12-08T10:00:00Z' }],
      }] }
    }
    return { rows: [{ total: 0 }] }
  })
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/dashboard/stats`, { headers: { Cookie: adminCookie() } })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.total, 8)
  assert.equal(body.activeSubscriptions, 5)
  assert.equal(body.inactiveSubscriptions, 3)
  assert.equal(body.restaurantsWithActiveMenu, 7)
  assert.equal(body.recentMenuUpdates.length, 1)
})

test('database health endpoint reports availability and hides connection details', async (t) => {
  const failingDatabase = createDatabase(async () => {
    throw new Error('private host and credentials')
  })
  const baseUrl = await listen(t, createApp({ db: failingDatabase }))

  const response = await fetch(`${baseUrl}/health/database`)
  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    status: 'error',
    database: 'unavailable',
  })
})

test('existing auth UI can log in, receive an HttpOnly cookie, and read its session', async (t) => {
  const passwordHash = await bcrypt.hash('correct horse battery staple', 4)
  const database = createDatabase(async () => ({
    rows: [{
      id: '12',
      email: 'admin@example.test',
      password_hash: passwordHash,
      is_active: true,
      auth_token_version: 0,
    }],
  }))
  const baseUrl = await listen(t, createApp({ db: database }))

  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@example.test',
      password: 'correct horse battery staple',
    }),
  })

  assert.equal(loginResponse.status, 200)
  const cookie = loginResponse.headers.get('set-cookie')
  assert.match(cookie, /admin_token=/)
  assert.match(cookie, /HttpOnly/i)
  assert.equal((await loginResponse.json()).email, 'admin@example.test')
  assert.equal(cookie.toLowerCase().includes('secure'), false)

  const sessionResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: cookie.split(';')[0] },
  })
  assert.equal(sessionResponse.status, 200)
  assert.deepEqual(await sessionResponse.json(), {
    id: '12',
    email: 'admin@example.test',
    displayName: 'System Administrator',
    phone: '',
    role: 'Administrator',
    lastLoginAt: null,
  })
})

test('invalid credentials use a generic unauthorized response', async (t) => {
  const database = createDatabase()
  const baseUrl = await listen(t, createApp({ db: database }))

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'missing@example.test', password: 'wrong-password' }),
  })

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'Invalid credentials.' })
})

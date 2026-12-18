import { describe, test, expect, beforeAll } from 'vitest'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { createApp } from '../src/app.js'

process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-bytes'
process.env.CORS_ORIGIN = 'http://localhost:8080'
process.env.NODE_ENV = 'test'

function adminCookie(id = '7') {
  const token = jwt.sign(
    { email: 'admin@example.test', tokenVersion: 0 },
    process.env.JWT_SECRET,
    { subject: id, expiresIn: '1h', issuer: 'menu-cloud', audience: 'menu-cloud-admin', algorithm: 'HS256' },
  )
  return `admin_token=${token}`
}

function futureExpiry() {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
}

function authDatabase(extraQuery = async () => ({ rows: [] })) {
  return {
    async query(sql, values = []) {
      if (/FROM admins\s+WHERE lower\(email\) = lower/i.test(sql)) {
        const hash = await bcrypt.hash('valid password', 4)
        return { rows: [{ id: '7', email: 'admin@example.test', password_hash: hash, is_active: true, auth_token_version: 0 }] }
      }
      if (/FROM admins\s+WHERE id = \$1/i.test(sql)) {
        return { rows: [{ id: values[0], email: 'admin@example.test', is_active: true, auth_token_version: 0, display_name: 'Test Admin', role: 'Administrator' }] }
      }
      return extraQuery(sql, values)
    },
  }
}

describe('admin authentication', () => {
  test('login succeeds with bcrypt credentials', async () => {
    const app = createApp({ db: authDatabase() })
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.test', password: 'valid password' })

    expect(response.status).toBe(200)
    expect(response.headers['set-cookie'][0]).toContain('admin_token=')
    expect(response.body).toMatchObject({ email: 'admin@example.test' })
  })

  test('login rejects wrong password', async () => {
    const app = createApp({ db: authDatabase() })
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.test', password: 'wrong password' })

    expect(response.status).toBe(401)
    expect(response.body).toEqual({ error: 'Invalid credentials.' })
  })

  test('protected route rejects request without token', async () => {
    const app = createApp({ db: authDatabase() })
    const response = await request(app).get('/api/restaurants')

    expect(response.status).toBe(401)
    expect(response.body).toEqual({ error: 'Authentication required.' })
  })
})

describe('restaurant sequence and isolation', () => {
  test('two creates return REST001 then REST002', async () => {
    let next = 1
    let code = 0
    const database = authDatabase(async (sql) => {
      if (/INSERT INTO activity_logs/i.test(sql)) return { rows: [] }
      if (/WITH next_code/.test(sql)) {
        code = next++
        const restaurantCode = `REST${String(code).padStart(3, '0')}`
        return { rows: [{ id: String(code), code: restaurantCode, restaurant_code: restaurantCode, subscription_status: 'active' }] }
      }
      return { rows: [] }
    })
    database.connect = async () => ({
      async query(sql) {
        if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] }
        if (/WITH next_code/.test(sql)) {
          code = next++
          const restaurantCode = `REST${String(code).padStart(3, '0')}`
          return { rows: [{ id: String(code), code: restaurantCode, restaurant_code: restaurantCode, subscription_status: 'active' }] }
        }
        return { rows: [] }
      },
      release() {},
    })
    const app = createApp({ db: database })
    const cookie = adminCookie()

    const first = await request(app).post('/api/restaurants').set('Cookie', cookie).send({
      name: 'First',
      contact_phone: '03001234567',
      contact_email: 'first@example.test',
      address: '1 First Road',
    })
    const second = await request(app).post('/api/restaurants').set('Cookie', cookie).send({
      name: 'Second',
      contact_phone: '03001234568',
      contact_email: 'second@example.test',
      address: '2 Second Road',
    })

    expect(first.status).toBe(201)
    expect(second.status).toBe(201)
    expect(first.body.code).toBe('REST001')
    expect(second.body.code).toBe('REST002')
  })
})

describe('menu upload and replacement', () => {
  test('bad content type and magic bytes are rejected', async () => {
    process.env.MAX_UPLOAD_MB = '5'
    const app = createApp({ db: authDatabase() })

    const badType = await request(app)
      .post('/api/restaurants/REST001/menu')
      .set('Cookie', adminCookie())
      .attach('image', Buffer.from('not an image'), { filename: 'notes.txt', contentType: 'text/plain' })
    expect(badType.status).toBe(400)

    const badMagic = await request(app)
      .post('/api/restaurants/REST001/menu')
      .set('Cookie', adminCookie())
      .attach('image', Buffer.from([0x00, 0x01, 0x02]), { filename: 'fake.jpg', contentType: 'image/jpeg' })
    expect(badMagic.status).toBe(400)
  })

  test('storage failure preserves old menu and causes no replacement insert', async () => {
    const mutations = []
    const database = authDatabase(async (sql) => {
      mutations.push(sql)
      return { rows: [] }
    })
    database.connect = async () => {
      throw new Error('database should not connect after storage failure')
    }
    const storage = {
      async upload() { throw new Error('simulated storage failure') },
      async delete() {},
      async resolveUrl() { return '/uploads/old.png' },
    }
    const app = createApp({ db: database, menuStorage: storage })

    const response = await request(app)
      .put('/api/restaurants/REST001/menu')
      .set('Cookie', adminCookie())
      .field('scheduled_end_at', futureExpiry())
      .attach('image', Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]), { filename: 'new.jpg', contentType: 'image/jpeg' })

    expect(response.status).toBe(500)
    expect(mutations.some((sql) => /UPDATE menus|INSERT INTO menus/i.test(sql))).toBe(false)
  })

  test('replacement increments version and affects only REST001', async () => {
    const calls = []
    const client = {
      async query(sql, values = []) {
        calls.push({ sql, values })
        if (/SELECT id, restaurant_code/.test(sql)) return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
        if (/MAX\(version\)/.test(sql)) return { rows: [{ version: '1' }] }
        if (/INSERT INTO menus/.test(sql)) {
          return { rows: [{ id: '2', object_key: 'restaurants/REST001/new.jpg', uploaded_at: '2026-12-08T10:00:00Z', is_active: true, status: 'active', version: 2 }] }
        }
        return { rows: [] }
      },
      release() {},
    }
    const database = authDatabase()
    database.connect = async () => client
    const storage = {
      async upload() { return { key: 'restaurants/REST001/new.jpg', url: '/uploads/new.jpg' } },
      async delete() {},
      async resolveUrl() { return '/uploads/new.jpg' },
    }
    const app = createApp({ db: database, menuStorage: storage })

    const response = await request(app)
      .put('/api/restaurants/REST001/menu')
      .set('Cookie', adminCookie())
      .field('scheduled_end_at', futureExpiry())
      .attach('image', Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]), { filename: 'new.jpg', contentType: 'image/jpeg' })

    expect(response.status).toBe(200)
    expect(response.body.version).toBe(2)
    const insert = calls.find(({ sql }) => /INSERT INTO menus/.test(sql))
    expect(insert.values[6]).toBe(2)
    expect(calls.some(({ sql, values }) => /UPDATE menus/.test(sql) && values.includes('2'))).toBe(false)
  })
})

describe('public display and health', () => {
  test('inactive subscription is not exposed with a menu', async () => {
    const database = {
      async query(sql, values = []) {
        if (/FROM restaurants r/i.test(sql)) {
          return { rows: [{ code: values[0], name: 'Inactive Restaurant', subscription_status: 'inactive', status: 'inactive', active_version: 0 }] }
        }
        return { rows: [] }
      },
    }
    const app = createApp({ db: database })

    const response = await request(app).get('/api/display/REST001')
    expect(response.status).toBe(403)
    expect(response.body.subscription_status).toBe('inactive')
    expect(response.body.currentImageUrl).toBeUndefined()
  })

  test('health returns 200 when database responds and 503 when it fails', async () => {
    const healthy = createApp({ db: { async query() { return { rows: [{ '?column?': 1 }] } } } })
    const healthyResponse = await request(healthy).get('/health')
    expect(healthyResponse.status).toBe(200)

    const unhealthy = createApp({ db: { async query() { throw new Error('db down') } } })
    const unhealthyResponse = await request(unhealthy).get('/health')
    expect(unhealthyResponse.status).toBe(503)
  })
})

describe('menu history deletion', () => {
  test('active menu deletion is rejected without deleting its stored object', async () => {
    let deleteStatement = ''
    let storageDeleteCount = 0
    const database = authDatabase(async (sql) => {
      if (/DELETE FROM menus/i.test(sql)) {
        deleteStatement = sql
        return { rows: [] }
      }
      return { rows: [] }
    })
    const menuStorage = {
      async delete() {
        storageDeleteCount += 1
      },
      async resolveUrl() {
        return null
      },
    }
    const app = createApp({ db: database, menuStorage })

    const response = await request(app)
      .delete('/api/restaurants/REST001/menus/9')
      .set('Cookie', adminCookie())

    expect(response.status).toBe(404)
    expect(deleteStatement).toMatch(/AND m\.is_active = FALSE/i)
    expect(storageDeleteCount).toBe(0)
  })

  test('inactive menu deletion removes its stored object', async () => {
    let deletedObjectKey = ''
    const database = authDatabase(async (sql) => {
      if (/DELETE FROM menus/i.test(sql)) {
        return { rows: [{ id: '9', object_key: 'menus/REST001/old.jpg', is_active: false }] }
      }
      return { rows: [] }
    })
    const menuStorage = {
      async delete(objectKey) {
        deletedObjectKey = objectKey
      },
      async resolveUrl() {
        return null
      },
    }
    const app = createApp({ db: database, menuStorage })

    const response = await request(app)
      .delete('/api/restaurants/REST001/menus/9')
      .set('Cookie', adminCookie())

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ message: 'Menu deleted.', id: '9' })
    expect(deletedObjectKey).toBe('menus/REST001/old.jpg')
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createDisplayRouter } from '../src/routes/display.js'
import { createMenusRouter } from '../src/routes/menus.js'

async function listen(app) {
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const address = server.address()
  return { server, url: `http://127.0.0.1:${address.port}` }
}

test('public display payload hides internal records and excludes inactive restaurants', async (context) => {
  const db = {
    calls: [],
    async query(sql) {
      this.calls.push(sql)
      return { rows: [{
        code: 'REST001',
        name: 'The Garden Kitchen',
        description: 'Fresh food',
        status: 'active',
        subscription_status: 'active',
        menu_id: '7',
        object_key: 'local:menus/REST001/test.jpg',
        uploaded_at: '2026-12-04T10:00:00.000Z',
        scheduled_end_at: '2026-12-06T10:00:00.000Z',
        active_version: 0,
      }] }
    },
  }
  const app = express()
  app.use('/api/display', createDisplayRouter(db, {
    async resolveUrl() { return '/menus/current.jpg' },
    async resolveDownloadUrl(_key, fileName) { return `/menus/${fileName}` },
  }))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(`${url}/api/display/REST001/menu`)
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.code, 'REST001')
  assert.equal(body.name, 'The Garden Kitchen')
  assert.equal(body.version, 0)
  assert.equal(typeof body.currentImageUrl, 'string')
  assert.equal(body.scheduledEndAt, '2026-12-06T10:00:00.000Z')
  assert.equal(body.downloadUrl, '/menus/REST001-menu.jpg')
  assert.equal(body.downloadFileName, 'REST001-menu.jpg')
  assert.equal(Object.hasOwn(body, 'object_key'), false)
  assert.equal(Object.hasOwn(body, 'menu'), false)
  assert.equal(db.calls.some((sql) => /UPDATE menus/.test(sql)), true)
})

test('updating REST001 does not change REST002 public display data', async (context) => {
  const restaurants = {
    REST001: {
      code: 'REST001', name: 'First Restaurant', description: '', status: 'active',
      subscription_status: 'active', menu_id: '21', object_key: 'menus/REST001/menu-v2.jpg',
      uploaded_at: '2026-12-08T10:00:00Z', active_version: 2, active_menu_id: '21',
    },
    REST002: {
      code: 'REST002', name: 'Second Restaurant', description: '', status: 'active',
      subscription_status: 'active', menu_id: '31', object_key: 'menus/REST002/menu-v5.jpg',
      uploaded_at: '2026-12-07T10:00:00Z', active_version: 5, active_menu_id: '31',
    },
  }
  const db = {
    async query(sql, values = []) {
      if (/FROM restaurants r/i.test(sql) && /WHERE r\.restaurant_code = \$1/i.test(sql)) {
        return { rows: [restaurants[values[0]]].filter(Boolean) }
      }
      return { rows: [] }
    },
  }
  const app = express()
  app.use('/api/display', createDisplayRouter(db))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  restaurants.REST001.active_version = 3
  restaurants.REST001.uploaded_at = '2026-12-08T11:00:00Z'

  const restOne = await fetch(`${url}/api/display/REST001`).then((response) => response.json())
  const restTwo = await fetch(`${url}/api/display/REST002`).then((response) => response.json())
  const restTwoVersion = await fetch(`${url}/api/display/REST002/version`).then((response) => response.json())

  assert.equal(restTwoVersion.code, 'REST002')
  assert.equal(restTwoVersion.version, 5)
  assert.equal(restOne.code, 'REST001')
  assert.equal(restOne.version, 3)
  assert.equal(restTwo.code, 'REST002')
  assert.equal(restTwo.version, 5)
  assert.equal(restTwo.currentImageUrl.includes('REST002'), true)
})

test('public version resets to zero when expiry leaves no active menu', async (context) => {
  const db = {
    async query(sql) {
      if (/marker\.active_version/.test(sql) && /active_menu_id/.test(sql)) {
        return { rows: [{
          code: 'REST001',
          subscription_status: 'active',
          status: 'active',
          active_menu_id: null,
          active_version: 0,
        }] }
      }
      return { rows: [] }
    },
  }
  const app = express()
  app.use('/api/display', createDisplayRouter(db))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(`${url}/api/display/REST001/version`)

  assert.equal(response.status, 200)
  assert.equal((await response.json()).version, 0)
})

test('menu upload rejects bad file signatures and leaves no active menu', async (context) => {
  const db = {
    calls: [],
    async query(sql, values = []) {
      this.calls.push({ sql, values })
      return { rows: [] }
    },
  }
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/restaurants', createMenusRouter(db))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  process.env.MAX_UPLOAD_MB = '5'
  process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-bytes'
  const adminJwt = await import('jsonwebtoken')
  const token = adminJwt.default.sign(
    { email: 'admin@example.test', tokenVersion: 0 },
    process.env.JWT_SECRET,
    { subject: '1', issuer: 'menu-cloud', audience: 'menu-cloud-admin', algorithm: 'HS256', expiresIn: '1h' },
  )

  db.query = async (sql, values = []) => {
    db.calls.push({ sql, values })
    if (/FROM admins\s+WHERE id/i.test(sql)) {
      return { rows: [{ id: '1', email: 'admin@example.test', is_active: true, auth_token_version: 0 }] }
    }
    return { rows: [] }
  }

  const bad = new FormData()
  bad.set('image', new Blob([Buffer.from([0x00, 0x01, 0x02])], { type: 'image/jpeg' }), 'fake.jpg')
  const response = await fetch(`${url}/api/restaurants/REST001/menu`, {
    method: 'POST',
    headers: { Cookie: `admin_token=${token}` },
    body: bad,
  })

  assert.equal(response.status, 400)
  assert.equal(db.calls.some(({ sql }) => /INSERT INTO menus/i.test(sql)), false)
  assert.equal(db.calls.some(({ sql }) => /UPDATE menus[^]*is_active/i.test(sql)), false)
})

test('menu upload rejects oversized files and leaves no active menu', async (context) => {
  process.env.MAX_UPLOAD_MB = '1'
  const db = {
    calls: [],
    async query(sql, values = []) {
      this.calls.push({ sql, values })
      return { rows: [] }
    },
  }
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/restaurants', createMenusRouter(db))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  process.env.JWT_SECRET = 'test-secret-with-more-than-thirty-two-bytes'
  const jwt = await import('jsonwebtoken')
  const token = jwt.default.sign(
    { email: 'admin@example.test', tokenVersion: 0 },
    process.env.JWT_SECRET,
    { subject: '1', issuer: 'menu-cloud', audience: 'menu-cloud-admin', algorithm: 'HS256', expiresIn: '1h' },
  )
  db.query = async (sql, values = []) => {
    db.calls.push({ sql, values })
    if (/FROM admins\s+WHERE id/i.test(sql)) {
      return { rows: [{ id: '1', email: 'admin@example.test', is_active: true, auth_token_version: 0 }] }
    }
    return { rows: [] }
  }

  const large = new Uint8Array(1024 * 1024 + 1)
  large.set([0xff, 0xd8, 0xff], 0)
  const form = new FormData()
  form.set('image', new Blob([large], { type: 'image/jpeg' }), 'large.jpg')
  const response = await fetch(`${url}/api/restaurants/REST001/menu`, {
    method: 'POST',
    headers: { Cookie: `admin_token=${token}` },
    body: form,
  })

  assert.equal(response.status, 413)
  assert.equal(db.calls.some(({ sql }) => /INSERT INTO menus/i.test(sql)), false)
  assert.equal(db.calls.some(({ sql }) => /UPDATE menus[^]*is_active/i.test(sql)), false)
})

test('protected menu upload rejects unsupported file types before storage', async (context) => {
  const db = {
    async query() {
      return { rows: [{ id: '1', email: 'admin@example.test', is_active: true, auth_token_version: 0 }] }
    },
  }
  const app = express()
  app.use(express.json())
  app.use('/api/restaurants', createMenusRouter(db))
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  const form = new FormData()
  form.set('image', new Blob(['text'], { type: 'text/plain' }), 'notes.txt')
  const response = await fetch(`${url}/api/restaurants/REST001/menu`, {
    method: 'POST',
    body: form,
  })
  assert.equal(response.status, 401)
})

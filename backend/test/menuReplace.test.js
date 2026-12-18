import test from 'node:test'
import assert from 'node:assert/strict'
import { createMenuService } from '../src/services/menuService.js'

function createClient(handler) {
  return {
    calls: [],
    async query(sql, values = []) {
      this.calls.push({ sql, values })
      return handler(sql, values)
    },
    release() {},
  }
}

const file = {
  mimetype: 'image/jpeg',
  originalname: 'menu.jpg',
  size: 1234,
  buffer: Buffer.from([0xff, 0xd8, 0xff]),
}

const futureExpiry = () => new Date(Date.now() + 60 * 60 * 1000).toISOString()

test('first menu upload conflicts when an active menu already exists', async () => {
  const client = createClient((sql) => {
    if (/SELECT id, restaurant_code/.test(sql)) return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    if (/SELECT id FROM menus/.test(sql)) return { rows: [{ id: '9' }] }
    return { rows: [] }
  })
  const storage = {
    async upload() { return { key: 'restaurants/REST001/new.jpg', url: null } },
    async delete() {},
  }

  await assert.rejects(
    () => createMenuService({ connect: async () => client }, storage).firstUploadMenu('REST001', file, '7', futureExpiry()),
    (error) => error.statusCode === 409,
  )
})

test('menu replacement succeeds and increments the active version', async () => {
  const client = createClient((sql) => {
    if (/SELECT id, restaurant_code/.test(sql)) {
      return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    }
    if (/MAX\(version\)/.test(sql)) return { rows: [{ version: '1' }] }
    if (/INSERT INTO menus/.test(sql)) {
      return { rows: [{ id: '10', object_key: 'restaurants/REST001/new.jpg', uploaded_at: '2026-12-07T10:00:00Z', is_active: true, status: 'active', version: 2 }] }
    }
    return { rows: [] }
  })
  const storage = {
    uploaded: [],
    async upload({ restaurantCode }) {
      this.uploaded.push(restaurantCode)
      return { key: 'restaurants/REST001/new.jpg', url: '/uploads/new.jpg' }
    },
    async delete() {},
  }
  const database = { connect: async () => client }

  const menu = await createMenuService(database, storage).replaceMenu('REST001', file, '7', futureExpiry())

  assert.equal(menu.version, 2)
  assert.deepEqual(storage.uploaded, ['REST001'])
  assert.equal(client.calls.some(({ sql }) => /INSERT INTO menus/.test(sql)), true)
  assert.equal(client.calls.some(({ sql }) => /scheduled_end_at = NOW\(\)/.test(sql)), true)
  const insertQuery = client.calls.find(({ sql }) => /INSERT INTO menus/.test(sql))
  assert.match(insertQuery.sql, /scheduled_start_at[\s\S]*NOW\(\)/)
  assert.equal(client.calls.find(({ sql }) => /INSERT INTO menus/.test(sql)).values[6], 2)
})

test('menu replacement prunes older inactive records and deletes their stored objects after commit', async () => {
  const client = createClient((sql) => {
    if (/SELECT id, restaurant_code/.test(sql)) return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    if (/MAX\(version\)/.test(sql)) return { rows: [{ version: '4' }] }
    if (/INSERT INTO menus/.test(sql)) {
      return { rows: [{ id: '15', object_key: 'restaurants/REST001/new.jpg', uploaded_at: '2026-12-09T10:00:00Z', is_active: true, status: 'active', version: 5 }] }
    }
    if (/WITH retained_menus/.test(sql)) {
      return { rows: [{ object_key: 'restaurants/REST001/old-1.jpg' }, { object_key: 'restaurants/REST001/old-2.jpg' }] }
    }
    return { rows: [] }
  })
  const deletedObjects = []
  const storage = {
    async upload() { return { key: 'restaurants/REST001/new.jpg', url: '/uploads/new.jpg' } },
    async delete(objectKey) {
      deletedObjects.push({ objectKey, afterCommit: client.calls.some(({ sql }) => sql === 'COMMIT') })
    },
  }

  await createMenuService({ connect: async () => client }, storage).replaceMenu('REST001', file, '7', futureExpiry())

  const pruneQuery = client.calls.find(({ sql }) => /WITH retained_menus/.test(sql))
  assert.ok(pruneQuery)
  assert.match(pruneQuery.sql, /ORDER BY is_active DESC, uploaded_at DESC, id DESC\s+LIMIT \$2/)
  assert.match(pruneQuery.sql, /AND is_active = FALSE/)
  assert.deepEqual(pruneQuery.values, ['1', 3])
  assert.deepEqual(deletedObjects, [
    { objectKey: 'restaurants/REST001/old-1.jpg', afterCommit: true },
    { objectKey: 'restaurants/REST001/old-2.jpg', afterCommit: true },
  ])
})

test('first upload also prunes history beyond the retention limit', async () => {
  const client = createClient((sql) => {
    if (/SELECT id, restaurant_code/.test(sql)) return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    if (/SELECT id FROM menus/.test(sql)) return { rows: [] }
    if (/INSERT INTO menus/.test(sql)) {
      return { rows: [{ id: '20', object_key: 'restaurants/REST001/new.jpg', uploaded_at: '2026-12-09T10:00:00Z', is_active: true, status: 'active', version: 1 }] }
    }
    if (/WITH retained_menus/.test(sql)) return { rows: [{ object_key: 'restaurants/REST001/old.jpg' }] }
    return { rows: [] }
  })
  const deletedObjects = []
  const storage = {
    async upload() { return { key: 'restaurants/REST001/new.jpg', url: '/uploads/new.jpg' } },
    async delete(objectKey) { deletedObjects.push(objectKey) },
  }

  await createMenuService({ connect: async () => client }, storage).firstUploadMenu('REST001', file, '7', futureExpiry())

  assert.equal(client.calls.some(({ sql }) => /WITH retained_menus/.test(sql)), true)
  assert.deepEqual(deletedObjects, ['restaurants/REST001/old.jpg'])
})

test('storage failure keeps the old menu active', async () => {
  let connectCount = 0
  const database = {
    async connect() {
      connectCount += 1
      throw new Error('database should not start after storage failure')
    },
  }
  const storage = {
    async upload() {
      throw new Error('simulated storage failure')
    },
  }

  await assert.rejects(
    () => createMenuService(database, storage).replaceMenu('REST001', file, '7', futureExpiry()),
    /simulated storage failure/,
  )
  assert.equal(connectCount, 0)
})

test('replacing REST001 does not modify REST002', async () => {
  const client = createClient((sql, values) => {
    if (/SELECT id, restaurant_code/.test(sql)) {
      assert.equal(values[0], 'REST001')
      return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    }
    if (/MAX\(version\)/.test(sql)) {
      assert.deepEqual(values, ['1'])
      return { rows: [{ version: '3' }] }
    }
    if (/INSERT INTO menus/.test(sql)) {
      assert.equal(values[0], '1')
      assert.notEqual(values[0], '2')
      return { rows: [{ id: '12', object_key: 'restaurants/REST001/new.jpg', uploaded_at: '2026-12-07T10:00:00Z', is_active: true, status: 'active', version: 4 }] }
    }
    return { rows: [] }
  })
  const storage = {
    async upload() { return { key: 'restaurants/REST001/new.jpg', url: '/uploads/new.jpg' } },
    async delete() {},
  }

  const menu = await createMenuService({ connect: async () => client }, storage).replaceMenu('REST001', file, '7', futureExpiry())

  assert.equal(menu.version, 4)
  assert.equal(client.calls.some(({ sql, values }) => /UPDATE menus/.test(sql) && values.includes('2')), false)
})

test('database time rejects an expiry that is no longer in the future', async () => {
  const serverNow = new Date('2030-01-01T12:00:00.000Z')
  const client = createClient((sql) => {
    if (/SELECT id, restaurant_code/.test(sql)) return { rows: [{ id: '1', restaurant_code: 'REST001' }] }
    if (/SELECT NOW\(\) AS server_now/.test(sql)) return { rows: [{ server_now: serverNow }] }
    return { rows: [] }
  })
  const storage = {
    async upload() { return { key: 'restaurants/REST001/new.jpg', url: null } },
    async delete() {},
  }

  await assert.rejects(
    () => createMenuService({ connect: async () => client }, storage)
      .replaceMenu('REST001', file, '7', serverNow.toISOString()),
    (error) => error.statusCode === 400 && /must be in the future/.test(error.message),
  )
  assert.equal(client.calls.some(({ sql }) => /INSERT INTO menus/.test(sql)), false)
  assert.equal(client.calls.some(({ sql }) => sql === 'ROLLBACK'), true)
})

test('schedule edits preserve upload time and only allow the newest menu to activate', async () => {
  const client = createClient((sql) => {
    if (/SELECT m\.id, m\.frozen_at, m\.uploaded_at/.test(sql)) {
      return { rows: [{ id: '10', uploaded_at: '2026-12-18T10:00:00.000Z' }] }
    }
    if (/SELECT NOW\(\) AS server_now/.test(sql)) return { rows: [{ server_now: new Date('2026-12-18T11:00:00.000Z') }] }
    return { rows: [] }
  })
  const database = {
    connect: async () => client,
    async query() { return { rows: [] } },
  }

  await createMenuService(database, {}).updateMenuSchedule(
    'REST001',
    10,
    '2026-12-18T12:00:00.000Z',
  )

  const update = client.calls.find(({ sql }) => /SET scheduled_start_at = m\.uploaded_at/.test(sql))
  assert.ok(update)
  assert.deepEqual(update.values, ['REST001', 10, '2026-12-18T12:00:00.000Z'])
  assert.match(update.sql, /NOT EXISTS \([\s\S]*FROM menus newer/)
})

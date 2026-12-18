import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  buildMenuObjectKey,
  createLocalStorageAdapter,
} from '../src/storage/LocalStorageAdapter.js'
import { createMenuStorageCompatibility } from '../src/storage/menuStorageCompatibility.js'
import { createStorageService } from '../src/storage/createStorageService.js'
import { validateEnvironment } from '../src/config/env.js'

test('buildMenuObjectKey uses the restaurant menu key format', () => {
  const key = buildMenuObjectKey('REST001', 'image/jpeg')
  assert.match(key, /^restaurants\/REST001\/menus\/\d+-[0-9a-f-]+\.jpg$/)
})

test('local storage adapter uploads, reads, and deletes an object', async (context) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'menu-storage-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const adapter = createLocalStorageAdapter({ directory, publicBaseUrl: '/uploads/menus' })
  const key = 'restaurants/REST002/menus/test.jpg'

  await adapter.upload(key, Buffer.from('image-data'), 'image/jpeg')
  const stored = await readFile(path.join(directory, 'restaurants_REST002_menus_test.jpg'), 'utf8')
  assert.equal(stored, 'image-data')
  assert.equal(await adapter.getReadUrl(key), '/uploads/menus/restaurants_REST002_menus_test.jpg')

  await adapter.delete(key)
})

test('S3 compatibility uploads persist the object key without an expiring read URL', async () => {
  const readUrlRequests = []
  const storage = {
    async upload() {},
    async delete() {},
    async getReadUrl(key) {
      readUrlRequests.push(key)
      return 'https://example.test/signed-menu-url'
    },
    async checkHealth() { return true },
  }
  const menuStorage = createMenuStorageCompatibility(storage, 's3')

  const uploaded = await menuStorage.upload({
    restaurantCode: 'REST001',
    mimeType: 'image/jpeg',
    buffer: Buffer.from([0xff, 0xd8, 0xff]),
  })

  assert.match(uploaded.key, /^restaurants\/REST001\/menus\//)
  assert.equal(uploaded.url, null)
  assert.deepEqual(readUrlRequests, [])
})

test('storage factory selects local or S3 and leaves unused providers as clear stubs', () => {
  assert.doesNotThrow(() => createStorageService({ STORAGE_PROVIDER: 'local' }))
  assert.doesNotThrow(() => createStorageService({
    STORAGE_PROVIDER: 's3',
    AWS_REGION: 'us-east-1',
    AWS_S3_BUCKET: 'private-menu-bucket',
  }))
  assert.throws(() => createStorageService({ STORAGE_PROVIDER: 's3' }), /AWS_REGION and AWS_S3_BUCKET/)
  assert.throws(() => createStorageService({ STORAGE_PROVIDER: 'azure' }), /not implemented yet/)
  assert.throws(() => createStorageService({ STORAGE_PROVIDER: 'gcs' }), /not implemented yet/)
  assert.throws(() => createStorageService({ STORAGE_PROVIDER: 'other' }), /STORAGE_PROVIDER must be one of/)
})

test('production requires S3 and upload limits cannot exceed 5 MB', () => {
  const productionEnv = {
    DATABASE_URL: 'postgresql://menu:test@db.example.test/menu',
    JWT_SECRET: 'a'.repeat(40),
    NODE_ENV: 'production',
    STORAGE_PROVIDER: 's3',
    AWS_REGION: 'us-east-1',
    AWS_S3_BUCKET: 'private-menu-bucket',
    CORS_ORIGIN: 'https://menu.example.test',
  }

  assert.equal(validateEnvironment(productionEnv), true)
  assert.throws(
    () => validateEnvironment({ ...productionEnv, STORAGE_PROVIDER: 'local' }),
    /STORAGE_PROVIDER=s3 is required in production/,
  )
  assert.throws(
    () => validateEnvironment({ ...productionEnv, MAX_UPLOAD_MB: '6' }),
    /MAX_UPLOAD_MB must be an integer from 1 to 5/,
  )
  assert.throws(
    () => validateEnvironment({ ...productionEnv, CORS_ORIGIN: 'http://localhost:3000' }),
    /CORS_ORIGIN must use HTTPS origins in production/,
  )
  assert.throws(
    () => validateEnvironment({ ...productionEnv, HOST: '127.0.0.1' }),
    /HOST must be 0.0.0.0 in production/,
  )
})

import crypto from 'node:crypto'
import path from 'node:path'
import { access, mkdir, unlink, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'

const extensions = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
])

export function buildMenuObjectKey(code, contentType) {
  const extension = extensions.get(contentType)
  if (!extension) throw new Error('Unsupported menu image content type.')
  const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 17)
  return `restaurants/${code}/menus/${timestamp}-${crypto.randomUUID()}${extension}`
}

export function createLocalStorageAdapter({ directory, publicBaseUrl = '/uploads/menus' } = {}) {
  const baseDirectory = directory || process.env.MENU_LOCAL_STORAGE_DIR
    || path.resolve(process.cwd(), 'uploads', 'menus')

  /** Uploads an object into the local development storage directory. */
  async function upload(key, buffer, contentType) {
    if (!Buffer.isBuffer(buffer)) throw new Error('Upload buffer must be a Buffer.')
    if (!key || !contentType) throw new Error('Object key and content type are required.')
    await mkdir(baseDirectory, { recursive: true })
    await writeFile(path.join(baseDirectory, key.replaceAll('/', '_')), buffer)
  }

  /** Deletes an object from local development storage. */
  async function deleteObject(key) {
    await unlink(path.join(baseDirectory, key.replaceAll('/', '_'))).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }

  /** Returns a browser-readable URL for a local object. */
  async function getReadUrl(key) {
    return `${publicBaseUrl}/${key.replaceAll('/', '_')}`
  }

  async function checkHealth() {
    await mkdir(baseDirectory, { recursive: true })
    await access(baseDirectory, constants.R_OK | constants.W_OK)
    return true
  }

  return { upload, delete: deleteObject, getReadUrl, checkHealth }
}

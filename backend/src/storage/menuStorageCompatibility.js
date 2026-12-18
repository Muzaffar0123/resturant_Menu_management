import { buildMenuObjectKey } from './LocalStorageAdapter.js'

export function createMenuStorageCompatibility(storage, provider = 'local') {
  /** Uploads a menu and returns the object key and read URL. */
  async function upload({ restaurantCode, mimeType, buffer }) {
    const key = buildMenuObjectKey(restaurantCode, mimeType)
    await storage.upload(key, buffer, mimeType)
    const url = provider === 'local' ? await storage.getReadUrl(key) : null
    return { key, url }
  }

  return {
    useS3: provider === 's3',
    upload,
    delete: (key) => storage.delete(key.startsWith('local:') ? key.slice('local:'.length) : key),
    checkHealth: () => storage.checkHealth(),
    resolveUrl: (key) => {
      const normalized = key.startsWith('local:') ? key.slice('local:'.length) : key
      if (key.startsWith('local:')) {
        return Promise.resolve(`/uploads/menus/${normalized.replaceAll('/', '_')}`)
      }
      return storage.getReadUrl(normalized)
    },
    resolveDownloadUrl: (key, fileName) => {
      const normalized = key.startsWith('local:') ? key.slice('local:'.length) : key
      return storage.getReadUrl(normalized, fileName)
    },
  }
}

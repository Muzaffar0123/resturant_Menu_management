/**
 * StorageService contract.
 * @typedef {object} StorageService
 * @property {(key: string, buffer: Buffer, contentType: string) => Promise<void>} upload
 * @property {(key: string) => Promise<void>} delete
 * @property {(key: string, downloadName?: string) => Promise<string>} getReadUrl
 * @property {() => Promise<boolean>} checkHealth
 */

/**
 * Creates a documented storage-service contract marker.
 */
export function assertStorageService(storage) {
  if (!storage || typeof storage.upload !== 'function'
    || typeof storage.delete !== 'function'
    || typeof storage.getReadUrl !== 'function'
    || typeof storage.checkHealth !== 'function') {
    throw new Error('Invalid StorageService implementation.')
  }
  return storage
}

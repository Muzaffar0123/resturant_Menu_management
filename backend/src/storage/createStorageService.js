import { assertStorageService } from './StorageService.js'
import { createLocalStorageAdapter } from './LocalStorageAdapter.js'
import {
  createAzureStorageAdapter,
  createGcsStorageAdapter,
  createS3StorageAdapter,
} from './CloudStorageStubs.js'

export function createStorageService(env = process.env) {
  const provider = (env.STORAGE_PROVIDER || 'local').toLowerCase()
  let storage

  if (provider === 'local') {
    storage = createLocalStorageAdapter({ directory: env.MENU_LOCAL_STORAGE_DIR })
  } else if (provider === 's3') {
    storage = createS3StorageAdapter(env)
  } else if (provider === 'azure') {
    storage = createAzureStorageAdapter()
  } else if (provider === 'gcs') {
    storage = createGcsStorageAdapter()
  } else {
    throw new Error('STORAGE_PROVIDER must be one of: local, s3, azure, gcs.')
  }

  return assertStorageService(storage)
}

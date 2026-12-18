import { createStorageService } from '../storage/createStorageService.js'
import { createMenuStorageCompatibility } from '../storage/menuStorageCompatibility.js'

export function createMenuStorageService(env = process.env) {
  const storage = createStorageService(env)
  const provider = (env.STORAGE_PROVIDER || 'local').toLowerCase()
  return createMenuStorageCompatibility(storage, provider)
}

import { Router } from 'express'
import multer from 'multer'
import { createAuthMiddleware } from '../middleware/auth.js'
import { HttpError } from '../middleware/httpError.js'
import { createMenuService } from '../services/menuService.js'
import { createMenuStorageService } from '../services/menuStorageService.js'
import { sseService } from '../services/sseService.js'
import { validateMenuFile } from '../middleware/fileValidation.js'

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
function getUploadLimit() {
  const maxUploadMb = Number.parseInt(process.env.MAX_UPLOAD_MB || '5', 10)
  const normalizedMb = Number.isFinite(maxUploadMb) && maxUploadMb > 0
    ? maxUploadMb
    : 5
  return { mb: normalizedMb, bytes: normalizedMb * 1024 * 1024 }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: getUploadLimit().bytes, files: 1 },
  fileFilter: (_request, file, callback) => {
    callback(null, allowedTypes.has(file.mimetype))
  },
})

function validateIdentifier(identifier) {
  const isCode = /^REST\d{3,}$/.test(identifier)
  const isId = /^\d+$/.test(identifier) && Number.isSafeInteger(Number(identifier))
  if (!isCode && !isId) throw new HttpError(400, 'Invalid restaurant identifier.')
}

export function createMenusRouter(database, storageOverride) {
  const router = Router()
  const storage = storageOverride || createMenuStorageService()
  const service = createMenuService(database, storage)

  router.use(createAuthMiddleware(database).requireAuth)

  router.get('/:code/menus', async (request, response) => {
    validateIdentifier(request.params.code)
    const menus = await service.listMenus(request.params.code)
    const mapped = await Promise.all(menus.map(async (menu) => ({
      ...menu,
      imageUrl: await storage.resolveUrl(menu.object_key),
    })))
    response.status(200).json(mapped)
  })

  const parseSchedule = (body, requireExpiry = false) => {
    const endValue = body?.scheduled_end_at
    const parseDate = (value, field) => {
      if (value === null || value === undefined || value === '') return null
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) throw new HttpError(400, `${field} must be a valid date and time.`)
      return date.toISOString()
    }
    const scheduledEndAt = parseDate(endValue, 'scheduled_end_at')
    if (requireExpiry && !scheduledEndAt) {
      throw new HttpError(400, 'scheduled_end_at is required.')
    }
    if (scheduledEndAt && new Date(scheduledEndAt) <= new Date()) {
      throw new HttpError(400, 'Expiry date and time must be in the future.')
    }
    return { scheduledEndAt }
  }

  const uploadHandler = async (request, response) => {
    validateIdentifier(request.params.code)
    validateMenuFile(request.file, getUploadLimit().mb)

    const { scheduledEndAt } = parseSchedule(request.body, true)
    const menu = await service.firstUploadMenu(request.params.code, request.file, request.admin.id, scheduledEndAt)
    if (!menu) throw new HttpError(404, 'Restaurant not found.')

    sseService.notifyMenuUpdate(request.params.code, {
      version: menu.id,
      uploadedAt: menu.uploaded_at,
    })
    response.status(201).json({
      id: menu.id,
      objectKey: menu.object_key,
      uploadedAt: menu.uploaded_at,
      isActive: menu.is_active,
    })
  }

  router.post('/:code/menu', upload.single('image'), uploadHandler)
  router.post('/:code/menus', upload.single('image'), uploadHandler)

  router.put('/:code/menu', upload.single('image'), async (request, response) => {
    validateIdentifier(request.params.code)
    validateMenuFile(request.file, getUploadLimit().mb)
    const { scheduledEndAt } = parseSchedule(request.body, true)
    const menu = await service.replaceMenu(request.params.code, request.file, request.admin.id, scheduledEndAt)
    if (!menu) throw new HttpError(404, 'Restaurant not found.')
    sseService.notifyMenuUpdate(request.params.code, {
      version: menu.version,
      uploadedAt: menu.uploaded_at,
    })
    response.status(200).json({
      id: menu.id,
      version: menu.version,
      objectKey: menu.object_key,
      uploadedAt: menu.uploaded_at,
      isActive: menu.is_active,
    })
  })

  router.get('/:code/menu/history', async (request, response) => {
    validateIdentifier(request.params.code)
    const menus = await service.listMenus(request.params.code)
    const mapped = await Promise.all(menus.map(async (menu) => ({
      id: menu.id,
      version: menu.version,
      status: menu.is_active ? 'active' : 'inactive',
      imageUrl: await storage.resolveUrl(menu.object_key),
      originalFileName: menu.original_name || menu.original_file_name,
      contentType: menu.mime_type || menu.content_type,
      fileSize: menu.file_size,
      uploadedAt: menu.uploaded_at,
      scheduledStartAt: menu.scheduled_start_at,
      scheduledEndAt: menu.scheduled_end_at,
      frozenAt: menu.frozen_at,
      isFrozen: Boolean(menu.frozen_at),
    })))
    response.status(200).json(mapped)
  })

  router.get('/:code/menu/version', async (request, response) => {
    validateIdentifier(request.params.code)
    const version = await service.getMenuVersion(request.params.code)
    if (!version) throw new HttpError(404, 'Restaurant not found.')
    response.status(200).json({
      activeMenuId: version.active_menu_id,
      activeVersion: version.active_version,
      lastUpdatedAt: version.last_updated_at,
    })
  })

  router.get('/:code/menu', async (request, response) => {
    validateIdentifier(request.params.code)
    const active = await service.getActiveMenu(request.params.code)
    if (!active) throw new HttpError(404, 'Active menu not found.')
    if (active.subscription_status === 'inactive' || active.status === 'inactive') {
      throw new HttpError(403, 'Subscription inactive.')
    }
    response.status(200).json({
      id: active.menu_id,
      version: active.menu_version || active.menu_id,
      status: 'active',
      imageUrl: active.object_key ? await storage.resolveUrl(active.object_key) : null,
      uploadedAt: active.uploaded_at,
      lastUpdatedAt: active.uploaded_at,
      scheduledStartAt: active.scheduled_start_at,
      scheduledEndAt: active.scheduled_end_at,
      frozenAt: active.frozen_at,
    })
  })

  router.get('/:code/menus/active', async (request, response) => {
    validateIdentifier(request.params.code)
    const active = await service.getActiveMenu(request.params.code)
    if (!active) throw new HttpError(404, 'Active menu not found.')
    if (active.subscription_status === 'inactive' || active.status === 'inactive') {
      throw new HttpError(403, 'Subscription inactive.')
    }
    response.status(200).json({
      id: active.menu_id,
      imageUrl: active.object_key ? await storage.resolveUrl(active.object_key) : null,
      uploadedAt: active.uploaded_at,
      scheduledStartAt: active.scheduled_start_at,
      scheduledEndAt: active.scheduled_end_at,
      frozenAt: active.frozen_at,
    })
  })

  router.put('/:code/menus/:menuId', async (request, response) => {
    validateIdentifier(request.params.code)
    const menuId = Number(request.params.menuId)
    if (!Number.isSafeInteger(menuId) || menuId < 1) throw new HttpError(400, 'Invalid menu id.')
    if (!Object.hasOwn(request.body || {}, 'is_active')) throw new HttpError(400, 'is_active is required.')
    if (typeof request.body.is_active !== 'boolean') throw new HttpError(400, 'is_active must be boolean.')
    const menu = await service.setActiveMenu(request.params.code, menuId, request.body.is_active)
    if (!menu) throw new HttpError(404, 'Menu not found.')
    if (menu.changed) {
      sseService.notifyMenuUpdate(request.params.code, { version: menu.active_version, uploadedAt: menu.uploaded_at })
    }
    response.status(200).json({
      id: menu.id,
      isActive: menu.is_active,
      uploadedAt: menu.uploaded_at,
      version: menu.active_version,
    })
  })

  router.patch('/:code/menus/:menuId/schedule', async (request, response) => {
    validateIdentifier(request.params.code)
    const menuId = Number(request.params.menuId)
    if (!Number.isSafeInteger(menuId) || menuId < 1) throw new HttpError(400, 'Invalid menu id.')
    const { scheduledEndAt } = parseSchedule(request.body, true)
    const menu = await service.updateMenuSchedule(request.params.code, menuId, scheduledEndAt)
    if (!menu) throw new HttpError(404, 'Menu not found.')
    sseService.notifyMenuUpdate(request.params.code, { version: menu.id, uploadedAt: menu.uploaded_at })
    response.status(200).json({ message: 'Menu schedule updated.', id: menu.id })
  })

  router.patch('/:code/menus/:menuId/freeze', async (request, response) => {
    validateIdentifier(request.params.code)
    const menuId = Number(request.params.menuId)
    if (!Number.isSafeInteger(menuId) || menuId < 1) throw new HttpError(400, 'Invalid menu id.')
    if (typeof request.body?.frozen !== 'boolean') throw new HttpError(400, 'frozen must be boolean.')
    const menu = await service.setMenuFrozen(request.params.code, menuId, request.body.frozen)
    if (!menu) throw new HttpError(404, 'Menu not found.')
    sseService.notifyMenuUpdate(request.params.code, { version: menu.id, uploadedAt: menu.uploaded_at })
    response.status(200).json({
      message: request.body.frozen ? 'Menu frozen.' : 'Menu unfrozen.',
      id: menu.id,
      isActive: menu.is_active,
      isFrozen: Boolean(menu.frozen_at),
    })
  })

  router.delete('/:code/menus/:menuId', async (request, response) => {
    validateIdentifier(request.params.code)
    const menuId = Number(request.params.menuId)
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      throw new HttpError(400, 'Invalid menu id.')
    }
    const deleted = await service.deleteMenu(request.params.code, menuId)
    if (!deleted) throw new HttpError(404, 'Menu not found.')
    await storage.delete(deleted.object_key)
    sseService.notifyMenuUpdate(request.params.code, {
      version: 0,
      uploadedAt: new Date().toISOString(),
    })
    response.status(200).json({ message: 'Menu deleted.', id: deleted.id })
  })

  return router
}

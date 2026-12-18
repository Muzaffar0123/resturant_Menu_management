import { Router } from 'express'
import { database } from '../config/db.js'
import { sseService } from '../services/sseService.js'
import { createMenuStorageService } from '../services/menuStorageService.js'
import { createMenuService } from '../services/menuService.js'

export function createDisplayRouter(db = database, storageOverride) {
  const router = Router()
  const storage = storageOverride || createMenuStorageService()
  const menuService = createMenuService(db, storage)
  const restaurantCodePattern = /^REST\d{3,}$/

  async function getDisplay(request, response) {
    const code = request.params.code
    if (!restaurantCodePattern.test(code)) {
      response.status(400).json({ error: 'Invalid restaurant code.' })
      return
    }
    await menuService.getActiveMenu(code)
    const { rows } = await db.query(`
      SELECT r.restaurant_code AS code,
             r.restaurant_name AS name,
             r.description,
             r.status,
             r.subscription_status,
             m.id AS menu_id,
             m.object_key,
             m.uploaded_at,
             m.scheduled_end_at,
             COALESCE(marker.active_version, m.version, 0) AS active_version
      FROM restaurants r
      LEFT JOIN menus m
        ON m.restaurant_id = r.id
       AND m.is_active = TRUE
      LEFT JOIN menu_update_markers marker
        ON marker.restaurant_id = r.id
      WHERE r.restaurant_code = $1
    `, [code])
    const restaurant = rows[0]
    if (!restaurant) {
      response.status(404).json({ error: 'Restaurant not found.' })
      return
    }
    if (restaurant.subscription_status === 'inactive' || restaurant.status === 'inactive') {
      response.status(403).json({
        code: restaurant.code,
        name: restaurant.name,
        subscription_status: 'inactive',
      })
      return
    }

    const imageUrl = restaurant.object_key
      ? await storage.resolveUrl(restaurant.object_key)
      : null
    const extension = restaurant.object_key?.match(/\.(jpe?g|png|webp)$/i)?.[0] || '.jpg'
    const downloadFileName = `${restaurant.code}-menu${extension}`
    const downloadUrl = restaurant.object_key && storage.resolveDownloadUrl
      ? await storage.resolveDownloadUrl(restaurant.object_key, downloadFileName)
      : imageUrl
    response.status(200).json({
      code: restaurant.code,
      name: restaurant.name,
      description: restaurant.description,
      subscriptionStatus: restaurant.subscription_status,
      currentImageUrl: imageUrl,
      version: restaurant.active_version,
      updatedAt: restaurant.uploaded_at,
      scheduledEndAt: restaurant.scheduled_end_at,
      downloadUrl,
      downloadFileName,
    })
  }

  router.get('/:code/version', async (request, response) => {
    const code = request.params.code
    if (!restaurantCodePattern.test(code)) {
      response.status(400).json({ error: 'Invalid restaurant code.' })
      return
    }
    await menuService.getActiveMenu(code)
    const { rows } = await db.query(`
      SELECT r.restaurant_code AS code,
             r.subscription_status,
             r.status,
               CASE WHEN m.id IS NULL THEN 0
                 ELSE COALESCE(marker.active_version, m.version, 0)
               END AS active_version,
             marker.last_updated_at,
             m.id AS active_menu_id
      FROM restaurants r
      LEFT JOIN menu_update_markers marker ON marker.restaurant_id = r.id
      LEFT JOIN menus m
        ON m.restaurant_id = r.id
       AND m.is_active = TRUE
      WHERE r.restaurant_code = $1
    `, [code])
    const restaurant = rows[0]
    if (!restaurant) {
      response.status(404).json({ error: 'Restaurant not found.' })
      return
    }
    if (restaurant.subscription_status === 'inactive' || restaurant.status === 'inactive') {
      response.status(403).json({ subscriptionStatus: 'inactive', version: 0 })
      return
    }
    response.status(200).json({
      code: restaurant.code,
      subscriptionStatus: restaurant.subscription_status,
      version: Number(restaurant.active_version || 0),
      updatedAt: restaurant.last_updated_at,
    })
  })

  router.get('/:code', getDisplay)
  router.get('/:code/menu', getDisplay)

  const streamHandler = (request, response) => {
    const { code } = request.params
    if (!restaurantCodePattern.test(code)) {
      response.status(400).json({ error: 'Invalid restaurant code.' })
      return
    }

    response.status(200)
    response.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    response.flushHeaders()
    response.write('event: connected\ndata: {}\n\n')
    sseService.addClient(code, response)

    const heartbeat = setInterval(() => {
      if (response.destroyed || response.writableEnded) {
        clearInterval(heartbeat)
        sseService.removeClient(code, response)
        return
      }
      try {
        response.write(': heartbeat\n\n')
      } catch {
        clearInterval(heartbeat)
        sseService.removeClient(code, response)
      }
    }, 25_000)
    heartbeat.unref?.()

    request.on('close', () => {
      clearInterval(heartbeat)
      sseService.removeClient(code, response)
    })
  }

  router.get('/:code/stream', streamHandler)
  router.get('/:code/events', streamHandler)

  return router
}

const router = createDisplayRouter()
export default router

import { Router } from 'express'
import { createRestaurantController } from '../controllers/restaurantController.js'
import { createAuthMiddleware } from '../middleware/auth.js'

export function createStatsRouter(database) {
  const router = Router()
  const controller = createRestaurantController(database)

  router.use(createAuthMiddleware(database).requireAuth)
  router.get('/', controller.stats)
  router.get('/stats', controller.stats)
  return router
}

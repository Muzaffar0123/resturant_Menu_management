import { Router } from 'express'
import { createRestaurantController } from '../controllers/restaurantController.js'
import { createAuthMiddleware } from '../middleware/auth.js'

export function createRestaurantsRouter(database) {
  const router = Router()
  const controller = createRestaurantController(database)

  router.use(createAuthMiddleware(database).requireAuth)
  router.get('/activity', controller.activity)
  router.delete('/activity', controller.clearActivity)
  router.get('/', controller.list)
  router.post('/', controller.create)
  router.get('/:code', controller.get)
  router.patch('/:code/subscription', controller.updateSubscription)
  router.patch('/:code/status', controller.updateStatus)
  router.patch('/:code', controller.update)
  router.delete('/:code', controller.remove)

  return router
}

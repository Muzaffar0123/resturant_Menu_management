import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createAuthController } from '../controllers/authController.js'
import { createAuthMiddleware } from '../middleware/auth.js'

export function createAuthRouter(database) {
  const router = Router()
  const controller = createAuthController(database)
  const auth = createAuthMiddleware(database)
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_request, response) {
      response.status(429).json({
        error: 'Too many login attempts. Please try again later.',
      })
    },
  })

  router.post('/login', loginLimiter, controller.login)
  router.post('/logout', auth.optionalAuth, controller.logout)
  router.get('/me', auth.requireAuth, controller.me)
  router.patch('/profile', auth.requireAuth, controller.updateProfile)
  router.patch('/email', auth.requireAuth, controller.updateEmail)
  router.patch('/password', auth.requireAuth, controller.changePassword)

  return router
}

import jwt from 'jsonwebtoken'
import { HttpError } from './httpError.js'
import {
  authCookieName,
  authTokenAudience,
  authTokenIssuer,
  getJwtSecret,
} from '../config/auth.js'

function readToken(request) {
  const authorization = request.get('authorization')
  const bearerToken = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : null
  return request.cookies?.[authCookieName] || bearerToken || null
}

function verifyToken(token) {
  let secret
  try {
    secret = getJwtSecret()
  } catch {
    throw new HttpError(503, 'Authentication is not configured.')
  }
  try {
    const claims = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: authTokenIssuer,
      audience: authTokenAudience,
    })
    if (typeof claims.sub !== 'string'
      || !/^\d+$/.test(claims.sub)
      || !Number.isSafeInteger(claims.tokenVersion)
      || claims.tokenVersion < 0) {
      throw new Error('Invalid token claims.')
    }
    return claims
  } catch {
    throw new HttpError(401, 'Authentication required.')
  }
}

async function authenticateRequest(request, database, required) {
  const token = readToken(request)
  if (!token) {
    if (required) throw new HttpError(401, 'Authentication required.')
    return
  }

  const claims = verifyToken(token)
  const { rows } = await database.query(
    `SELECT id, email, display_name, phone, role, last_login_at, is_active, auth_token_version
     FROM admins
     WHERE id = $1`,
    [claims.sub],
  )
  const admin = rows[0]
  if (!admin || admin.is_active === false || Number(admin.auth_token_version) !== claims.tokenVersion) {
    throw new HttpError(401, 'Authentication required.')
  }

  request.admin = {
    id: String(admin.id),
    email: admin.email,
    displayName: admin.display_name || 'System Administrator',
    phone: admin.phone || '',
    role: admin.role || 'Administrator',
    lastLoginAt: admin.last_login_at,
  }
}

export function createAuthMiddleware(database) {
  return {
    requireAuth(request, _response, next) {
      authenticateRequest(request, database, true).then(
        () => next(),
        next,
      )
    },
    optionalAuth(request, _response, next) {
      authenticateRequest(request, database, false).then(
        () => next(),
        (error) => {
          if (error instanceof HttpError && error.statusCode === 401) {
            next()
            return
          }
          next(error)
        },
      )
    },
  }
}

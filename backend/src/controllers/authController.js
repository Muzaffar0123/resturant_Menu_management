import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { HttpError } from '../middleware/httpError.js'
import {
  authClearCookieOptions,
  authCookieName,
  authCookieOptions,
  authTokenAudience,
  authTokenIssuer,
  getAuthTokenLifetime,
  getJwtSecret,
} from '../config/auth.js'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const dummyPasswordHash = bcrypt.hash('menu-cloud-auth-timing-placeholder', 12)

export function createAuthController(database) {
  return {
    async login(request, response) {
      const { email, password } = request.body || {}
      if (typeof email !== 'string' || !email.trim() || email.length > 254
        || !emailPattern.test(email.trim())
        || typeof password !== 'string' || !password
        || Buffer.byteLength(password) > 72) {
        throw new HttpError(400, 'Provide a valid email and a password of 1 to 72 UTF-8 bytes.')
      }

      const { rows } = await database.query(
        `SELECT id, email, password_hash, display_name, phone, role, is_active, auth_token_version
         FROM admins
         WHERE lower(email) = lower($1)`,
        [email.trim()],
      )
      const admin = rows[0]
      const passwordMatches = await bcrypt.compare(
        password,
        admin?.password_hash || await dummyPasswordHash,
      )
      if (!passwordMatches) throw new HttpError(401, 'Invalid credentials.')
      if (!admin.is_active) throw new HttpError(403, 'This administrator account is inactive.')

      await database.query(
        'UPDATE admins SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1',
        [admin.id],
      )

      let secret
      try {
        secret = getJwtSecret()
      } catch {
        throw new HttpError(503, 'Authentication is not configured.')
      }

      const token = jwt.sign(
        {
          email: admin.email,
          tokenVersion: Number(admin.auth_token_version),
        },
        secret,
        {
          subject: String(admin.id),
          expiresIn: getAuthTokenLifetime(),
          issuer: authTokenIssuer,
          audience: authTokenAudience,
          algorithm: 'HS256',
        },
      )
      response.cookie(authCookieName, token, authCookieOptions())
      response.status(200).json({
        id: String(admin.id),
        email: admin.email,
        displayName: admin.display_name || 'System Administrator',
        phone: admin.phone || '',
        role: admin.role || 'Administrator',
      })
    },

    async logout(request, response) {
      if (request.admin) {
        await database.query(
          `UPDATE admins
           SET auth_token_version = auth_token_version + 1,
               updated_at = NOW()
           WHERE id = $1`,
          [request.admin.id],
        )
      }
      response.clearCookie(authCookieName, authClearCookieOptions())
      response.status(200).json({ message: 'Logged out.' })
    },

    async me(request, response) {
      const { rows } = await database.query(`
        SELECT id, email, display_name, phone, role, last_login_at
        FROM admins
        WHERE id = $1
      `, [request.admin.id])
      const admin = rows[0]
      if (!admin) throw new HttpError(401, 'Authentication required.')
      response.status(200).json({
        id: String(admin.id),
        email: admin.email,
        displayName: admin.display_name || 'System Administrator',
        phone: admin.phone || '',
        role: admin.role || 'Administrator',
        lastLoginAt: admin.last_login_at,
      })
    },

    async updateProfile(request, response) {
      if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) {
        throw new HttpError(400, 'A JSON object is required.')
      }
      for (const key of Object.keys(request.body)) {
        if (!['displayName', 'phone'].includes(key)) throw new HttpError(400, `Unsupported field: ${key}.`)
      }
      const body = request.body
      const displayName = body.displayName
      const phone = body.phone
      if (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 120) {
        throw new HttpError(400, 'Display name must be 1 to 120 characters.')
      }
      if (phone !== undefined && (phone !== null && (typeof phone !== 'string' || phone.length > 40))) {
        throw new HttpError(400, 'Phone must be 40 characters or fewer.')
      }
      const normalizedPhone = phone === null || phone === undefined ? null : phone.trim() || null
      const { rows } = await database.query(`
        UPDATE admins
        SET display_name = $1,
            phone = $2,
            updated_at = NOW()
        WHERE id = $3
        RETURNING id, email, display_name, phone, role, last_login_at
      `, [displayName.trim(), normalizedPhone, request.admin.id])
      const admin = rows[0]
      response.status(200).json({
        id: String(admin.id),
        email: admin.email,
        displayName: admin.display_name || 'System Administrator',
        phone: admin.phone || '',
        role: admin.role || 'Administrator',
        lastLoginAt: admin.last_login_at,
      })
    },

    async updateEmail(request, response) {
      if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)
        || Object.keys(request.body).some((key) => key !== 'email')) {
        throw new HttpError(400, 'Only email may be provided.')
      }
      const email = request.body.email
      if (typeof email !== 'string' || !emailPattern.test(email.trim()) || email.length > 254) {
        throw new HttpError(400, 'Enter a valid email address.')
      }
      await database.query(`
        UPDATE admins
        SET email = $1,
            auth_token_version = auth_token_version + 1,
            updated_at = NOW()
        WHERE id = $2
      `, [email.trim().toLowerCase(), request.admin.id])
      response.clearCookie(authCookieName, authClearCookieOptions())
      response.status(200).json({ message: 'Email updated. Sign in again with the new email.' })
    },

    async changePassword(request, response) {
      if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)
        || Object.keys(request.body).some((key) => !['currentPassword', 'newPassword'].includes(key))) {
        throw new HttpError(400, 'Only currentPassword and newPassword may be provided.')
      }
      const { currentPassword, newPassword } = request.body
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        throw new HttpError(400, 'Current password and new password are required.')
      }
      const currentBytes = Buffer.byteLength(currentPassword)
      const newBytes = Buffer.byteLength(newPassword)
      if (currentBytes > 72 || newBytes < 12 || newBytes > 72) {
        throw new HttpError(400, 'New password must be 12 to 72 UTF-8 bytes.')
      }
      const { rows } = await database.query(
        'SELECT password_hash FROM admins WHERE id = $1',
        [request.admin.id],
      )
      if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
        throw new HttpError(401, 'Current password is incorrect.')
      }
      const passwordHash = await bcrypt.hash(newPassword, 12)
      await database.query(`
        UPDATE admins
        SET password_hash = $1,
            auth_token_version = auth_token_version + 1,
            updated_at = NOW()
        WHERE id = $2
      `, [passwordHash, request.admin.id])
      response.clearCookie(authCookieName, authClearCookieOptions())
      response.status(200).json({ message: 'Password changed. Sign in again.' })
    },
  }
}

export const authCookieName = 'admin_token'
export const authTokenIssuer = 'menu-cloud'
export const authTokenAudience = 'menu-cloud-admin'
export const authCookieLifetimeMs = 8 * 60 * 60 * 1000

export function getAuthTokenLifetime() {
  const lifetime = process.env.JWT_EXPIRES_IN || '8h'
  if (!/^[1-9]\d*(ms|s|m|h|d|w|y)$/.test(lifetime)) {
    throw new Error('JWT_EXPIRES_IN must be a positive duration such as 8h or 30m.')
  }
  return lifetime
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.')
  }
  return secret
}

export function authCookieOptions() {
  const configuredSecure = process.env.COOKIE_SECURE?.trim().toLowerCase()
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: configuredSecure ? configuredSecure === 'true' : process.env.NODE_ENV === 'production',
    maxAge: authCookieLifetimeMs,
    path: '/',
  }
}

export function authClearCookieOptions() {
  const { maxAge: _maxAge, ...options } = authCookieOptions()
  return options
}

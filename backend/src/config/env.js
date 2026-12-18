export function validateEnvironment(env = process.env) {
  /** Validate required runtime settings at startup. */
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required.');

  const cookieSecure = env.COOKIE_SECURE?.trim().toLowerCase()
  if (cookieSecure && !['true', 'false'].includes(cookieSecure)) {
    throw new Error('COOKIE_SECURE must be true or false.')
  }
  if (env.NODE_ENV === 'production' && cookieSecure === 'false') {
    throw new Error('COOKIE_SECURE=true is required in production.')
  }

  const maxUploadMb = Number(env.MAX_UPLOAD_MB || '5')
  if (!Number.isSafeInteger(maxUploadMb) || maxUploadMb < 1 || maxUploadMb > 5) {
    throw new Error('MAX_UPLOAD_MB must be an integer from 1 to 5.')
  }

  if (!env.JWT_SECRET || Buffer.byteLength(env.JWT_SECRET) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.')
  }

  const port = Number(env.PORT || 5000)
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.')
  }

  const host = env.HOST?.trim()
  if (env.NODE_ENV === 'production' && host && host !== '0.0.0.0') {
    throw new Error('HOST must be 0.0.0.0 in production.')
  }

  const storageProvider = (env.STORAGE_PROVIDER || 'local').toLowerCase()
  if (!['local', 's3'].includes(storageProvider)) {
    throw new Error('STORAGE_PROVIDER must be either local or s3.')
  }
  if (env.NODE_ENV === 'production' && storageProvider !== 's3') {
    throw new Error('STORAGE_PROVIDER=s3 is required in production.')
  }

  const corsOrigins = (env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (corsOrigins.length === 0 || corsOrigins.some((origin) => origin === '*')) {
    throw new Error('CORS_ORIGIN must contain explicit allowed origins, not wildcard *.');
  }
  if (env.NODE_ENV === 'production') {
    const insecureCors = corsOrigins.find((origin) => {
      try {
        const url = new URL(origin)
        return url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1'].includes(url.hostname)
      } catch {
        return true
      }
    })
    if (insecureCors) {
      throw new Error('CORS_ORIGIN must use HTTPS origins in production.')
    }
  }
  if (storageProvider === 's3') {
    if (!env.AWS_REGION || !env.AWS_S3_BUCKET) {
      throw new Error('AWS_REGION and AWS_S3_BUCKET are required when STORAGE_PROVIDER=s3.')
    }
  }

  return true;
}

import { HttpError } from './httpError.js'

export function notFoundHandler(_request, response) {
  response.status(404).json({ error: 'Route not found.' })
}

export function errorHandler(error, _request, response, _next) {
  if (error?.statusCode === 403) {
    response.status(403).json({ error: 'Origin not allowed by CORS.' })
    return
  }
  if (error?.code === 'LIMIT_FILE_SIZE') {
    response.status(413).json({ error: `The image exceeds the configured upload size limit.` })
    return
  }
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({ error: error.message })
    return
  }

  if (error?.code === '23505') {
    response.status(409).json({ error: 'A record with these values already exists.' })
    return
  }

  if (error?.type === 'entity.too.large') {
    response.status(413).json({ error: 'Request body is too large.' })
    return
  }

  if (error?.type === 'entity.parse.failed') {
    response.status(400).json({ error: 'Invalid JSON request body.' })
    return
  }

  if (process.env.NODE_ENV !== 'production') console.error('Unhandled API error:', error)
  response.status(500).json({ error: 'An unexpected server error occurred.' })
}

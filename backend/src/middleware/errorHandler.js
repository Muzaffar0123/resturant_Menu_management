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
    const conflicts = {
      restaurants_name_unique: 'A restaurant with this name already exists.',
      restaurants_name_unique_idx: 'A restaurant with this name already exists.',
      restaurants_contact_email_unique: 'This contact email is already assigned to another restaurant.',
      restaurants_email_unique_idx: 'This contact email is already assigned to another restaurant.',
      restaurants_contact_phone_unique: 'This contact phone number is already assigned to another restaurant.',
      restaurants_phone_unique_idx: 'This contact phone number is already assigned to another restaurant.',
    }
    if (conflicts[error.constraint]) {
      response.status(409).json({ error: conflicts[error.constraint] })
      return
    }
    response.status(409).json({ error: 'A record with these values already exists.' })
    return
  }

  if (error?.code === '23514') {
    response.status(400).json({ error: 'Restaurant details do not satisfy the required constraints.' })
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

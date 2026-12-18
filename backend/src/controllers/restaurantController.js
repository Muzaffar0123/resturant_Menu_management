import { createRestaurantService } from '../services/restaurantService.js'
import { HttpError } from '../middleware/httpError.js'
import { sseService } from '../services/sseService.js'

const allowedFields = new Set([
  'name',
  'restaurant_name',
  'description',
  'subscription_status',
  'subscription_started_at',
  'subscription_expires_at',
  'status',
  'contact_phone',
  'contact_email',
  'address',
])

function readBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'A JSON object is required.')
  }
  for (const key of Object.keys(body)) {
    if (!allowedFields.has(key)) throw new HttpError(400, `Unsupported field: ${key}.`)
  }
  return body
}

function readName(body, required) {
  const hasName = Object.hasOwn(body, 'name')
  const hasRestaurantName = Object.hasOwn(body, 'restaurant_name')
  if (hasName && hasRestaurantName) {
    throw new HttpError(400, 'Provide either name or restaurant_name, not both.')
  }
  if (!hasName && !hasRestaurantName) {
    if (required) throw new HttpError(400, 'Restaurant name is required.')
    return undefined
  }

  const name = body[hasName ? 'name' : 'restaurant_name']
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
    throw new HttpError(400, 'Restaurant name must be 1 to 120 characters.')
  }
  return name.trim()
}

function readDescription(body) {
  if (!Object.hasOwn(body, 'description')) return undefined
  const { description } = body
  if (description === null) return null
  if (typeof description !== 'string' || description.length > 2000) {
    throw new HttpError(400, 'Description must be a string of at most 2000 characters.')
  }
  return description.trim() || null
}

function readOptionalText(body, field, maxLength) {
  if (!Object.hasOwn(body, field)) return undefined
  const value = body[field]
  if (value === null) return null
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new HttpError(400, `${field} must be a string of at most ${maxLength} characters.`)
  }
  return value.trim() || null
}

function readRequiredText(body, field, maxLength) {
  const value = readOptionalText(body, field, maxLength)
  if (!value) {
    const label = field.replaceAll('_', ' ')
    throw new HttpError(400, `${label} is required.`)
  }
  return value
}

function readContactPhone(body, required = false) {
  if (!required && !Object.hasOwn(body, 'contact_phone')) return undefined
  const contactPhone = readRequiredText(body, 'contact_phone', 11)
  if (!/^[0-9]{11}$/.test(contactPhone)) {
    throw new HttpError(400, 'Contact phone must contain exactly 11 digits.')
  }
  return contactPhone
}

function readContactEmail(body, required = false) {
  if (!required && !Object.hasOwn(body, 'contact_email')) return undefined
  const contactEmail = readRequiredText(body, 'contact_email', 255).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new HttpError(400, 'Contact email must be a valid email address.')
  }
  return contactEmail
}

function readAddress(body, required = false) {
  if (!required && !Object.hasOwn(body, 'address')) return undefined
  return readRequiredText(body, 'address', 2000)
}

function readStatus(body) {
  if (!Object.hasOwn(body, 'status')) return undefined
  if (!['active', 'inactive'].includes(body.status)) {
    throw new HttpError(400, 'Status must be active or inactive.')
  }
  return body.status
}

function readTimestamp(body, field) {
  if (!Object.hasOwn(body, field)) return undefined
  if (body[field] === null || body[field] === '') return null
  if (typeof body[field] !== 'string' || Number.isNaN(Date.parse(body[field]))) {
    throw new HttpError(400, `${field} must be a valid ISO date-time or null.`)
  }
  return new Date(body[field]).toISOString()
}

function readSubscriptionStatus(body, required = false) {
  if (!Object.hasOwn(body, 'subscription_status')) {
    if (required) throw new HttpError(400, 'Subscription status is required.')
    return undefined
  }
  if (!['active', 'inactive'].includes(body.subscription_status)) {
    throw new HttpError(400, 'Subscription status must be active or inactive.')
  }
  return body.subscription_status
}

function validateIdentifier(identifier) {
  const isCode = /^REST\d{3,}$/.test(identifier)
  const isId = /^\d+$/.test(identifier) && Number.isSafeInteger(Number(identifier))
  if (!isCode && !isId) {
    throw new HttpError(400, 'Invalid restaurant identifier.')
  }
}

export function createRestaurantController(database) {
  const service = createRestaurantService(database)

  return {
    async list(request, response) {
      const search = typeof request.query.search === 'string' ? request.query.search.trim() : undefined
      if (search && search.length > 120) throw new HttpError(400, 'Search must be 120 characters or fewer.')
      const subscription = typeof request.query.subscription === 'string' ? request.query.subscription : 'all'
      if (!['all', 'active', 'inactive'].includes(subscription)) {
        throw new HttpError(400, 'Subscription filter must be all, active, or inactive.')
      }
      const sort = typeof request.query.sort === 'string' ? request.query.sort : 'created_desc'
      if (!['name_asc', 'name_desc', 'code_asc', 'code_desc', 'created_asc', 'created_desc'].includes(sort)) {
        throw new HttpError(400, 'Invalid sort option.')
      }
      const hasPagination = Object.hasOwn(request.query, 'page') || Object.hasOwn(request.query, 'limit')
      if (!hasPagination) {
        response.status(200).json(await service.listRestaurants({ search, subscription, sort }))
        return
      }
      const page = Math.max(1, Number.parseInt(request.query.page || '1', 10) || 1)
      const limit = Math.min(100, Math.max(1, Number.parseInt(request.query.limit || '20', 10) || 20))
      const restaurants = await service.listRestaurants({ search, subscription, sort, limit, offset: (page - 1) * limit })
      const countValues = []
      const countConditions = []
      if (search) {
        countValues.push(`%${search}%`)
        countConditions.push(`(restaurant_name ILIKE $${countValues.length} OR restaurant_code ILIKE $${countValues.length})`)
      }
      if (subscription === 'active' || subscription === 'inactive') {
        countValues.push(subscription)
        countConditions.push(`subscription_status = $${countValues.length}`)
      }
      const countWhere = countConditions.length ? `WHERE ${countConditions.join(' AND ')}` : ''
      const countResult = await database.query(
        `SELECT COUNT(*)::int AS total FROM restaurants ${countWhere}`,
        countValues,
      )
      const total = countResult.rows[0].total
      response.status(200).json({
        restaurants,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      })
    },

    async get(request, response) {
      validateIdentifier(request.params.code)
      const restaurant = await service.getRestaurant(request.params.code)
      if (!restaurant) throw new HttpError(404, 'Restaurant not found.')
      response.status(200).json(restaurant)
    },

    async create(request, response) {
      const body = readBody(request.body)
      const name = readName(body, true)
      const description = readDescription(body) ?? null
      const address = readAddress(body, true)
      const contactPhone = readContactPhone(body, true)
      const contactEmail = readContactEmail(body, true)
      const subscriptionStatus = readSubscriptionStatus(body) ?? 'active'
      const restaurant = await service.createRestaurant({
        name,
        description,
        address,
        contactPhone,
        contactEmail,
        subscriptionStatus,
      })
      await service.logActivity({
        adminId: request.admin?.id,
        restaurantId: restaurant.id,
        action: 'restaurant_created',
        details: { code: restaurant.code },
      })
      response.status(201).json(restaurant)
    },

    async update(request, response) {
      validateIdentifier(request.params.code)
      const body = readBody(request.body)
      const name = readName(body, false)
      const description = readDescription(body)
      const subscriptionStatus = readSubscriptionStatus(body)
      const subscriptionStartedAt = readTimestamp(body, 'subscription_started_at')
      const subscriptionExpiresAt = readTimestamp(body, 'subscription_expires_at')
      const status = readStatus(body)
      const contactPhone = readContactPhone(body)
      const contactEmail = readContactEmail(body)
      const address = readAddress(body)
      const fields = {}

      if (name !== undefined) fields.name = name
      if (description !== undefined) fields.description = description
      if (subscriptionStatus !== undefined) fields.subscriptionStatus = subscriptionStatus
      if (subscriptionStartedAt !== undefined) fields.subscriptionStartedAt = subscriptionStartedAt
      if (subscriptionExpiresAt !== undefined) fields.subscriptionExpiresAt = subscriptionExpiresAt
      if (status !== undefined) fields.status = status
      if (contactPhone !== undefined) fields.contactPhone = contactPhone
      if (contactEmail !== undefined) fields.contactEmail = contactEmail
      if (address !== undefined) fields.address = address
      if (Object.keys(fields).length === 0) {
        throw new HttpError(400, 'At least one supported field is required.')
      }

      const restaurant = await service.updateRestaurant(request.params.code, fields)
      if (!restaurant) throw new HttpError(404, 'Restaurant not found.')
      await service.logActivity({
        adminId: request.admin?.id,
        restaurantId: restaurant.id,
        action: 'restaurant_updated',
        details: fields,
      })
      response.status(200).json(restaurant)
    },

    async updateSubscription(request, response) {
      validateIdentifier(request.params.code)
      const body = readBody(request.body)
      const subscriptionStatus = readSubscriptionStatus(body, true)
      const subscriptionStartedAt = readTimestamp(body, 'subscription_started_at')
      const subscriptionExpiresAt = readTimestamp(body, 'subscription_expires_at')
      const fields = { subscriptionStatus }
      if (subscriptionStartedAt !== undefined) fields.subscriptionStartedAt = subscriptionStartedAt
      if (subscriptionExpiresAt !== undefined) fields.subscriptionExpiresAt = subscriptionExpiresAt
      const restaurant = await service.updateRestaurant(request.params.code, fields)
      if (!restaurant) throw new HttpError(404, 'Restaurant not found.')
      sseService.notifySubscriptionChange(request.params.code, { status: subscriptionStatus })
      await service.logActivity({
        adminId: request.admin?.id,
        restaurantId: restaurant.id,
        action: 'subscription_updated',
        details: { subscriptionStatus, subscriptionStartedAt, subscriptionExpiresAt },
      })
      response.status(200).json(restaurant)
    },

    async updateStatus(request, response) {
      validateIdentifier(request.params.code)
      const body = readBody(request.body)
      if (Object.keys(body).length !== 1) {
        throw new HttpError(400, 'Only status may be updated on this endpoint.')
      }
      const status = readStatus(body)
      if (!status) throw new HttpError(400, 'Status is required.')
      const restaurant = await service.updateRestaurant(request.params.code, { status })
      if (!restaurant) throw new HttpError(404, 'Restaurant not found.')
      sseService.notifySubscriptionChange(request.params.code, { status: restaurant.subscription_status })
      await service.logActivity({
        adminId: request.admin?.id,
        restaurantId: restaurant.id,
        action: 'restaurant_status_updated',
        details: { status },
      })
      response.status(200).json(restaurant)
    },

    async remove(request, response) {
      validateIdentifier(request.params.code)
      const deleted = await service.deleteRestaurant(request.params.code)
      if (!deleted) throw new HttpError(404, 'Restaurant not found.')
      await service.logActivity({
        adminId: request.admin?.id,
        restaurantId: null,
        action: 'restaurant_deleted',
        details: { code: deleted.code },
      })
      response.status(200).json({ message: 'Restaurant deleted.', code: deleted.code })
    },

    async activity(_request, response) {
      response.status(200).json(await service.getRecentActivity())
    },

    async clearActivity(_request, response) {
      await service.clearRecentActivity()
      response.status(200).json({ message: 'Recent activity cleared.' })
    },

    async stats(_request, response) {
      const stats = await service.getStats()
      response.status(200).json({
        total: Number(stats.total),
        active: Number(stats.active),
        inactive: Number(stats.inactive),
        activeRestaurants: Number(stats.activeRestaurants),
        inactiveRestaurants: Number(stats.inactiveRestaurants),
        activeSubscriptions: Number(stats.active),
        inactiveSubscriptions: Number(stats.inactive),
        restaurantsWithActiveMenu: Number(stats.withActiveMenus ?? stats.withMenus ?? 0),
        totalMenus: Number(stats.totalMenus),
        withMenus: Number(stats.withMenus),
        recentMenuUpdates: stats.recentMenuUpdates,
      })
    },
  }
}

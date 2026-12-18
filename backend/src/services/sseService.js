export class SseService {
  constructor() {
    this.clientsByRestaurant = new Map()
  }

  addClient(restaurantCode, response) {
    let clients = this.clientsByRestaurant.get(restaurantCode)
    if (!clients) {
      clients = new Set()
      this.clientsByRestaurant.set(restaurantCode, clients)
    }
    clients.add(response)
  }

  removeClient(restaurantCode, response) {
    const clients = this.clientsByRestaurant.get(restaurantCode)
    if (!clients) return
    clients.delete(response)
    if (clients.size === 0) this.clientsByRestaurant.delete(restaurantCode)
  }

  notify(restaurantCode, eventName, payload) {
    const clients = this.clientsByRestaurant.get(restaurantCode)
    if (!clients) return 0

    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`
    let notified = 0
    for (const response of clients) {
      try {
        response.write(data)
        notified += 1
      } catch {
        this.removeClient(restaurantCode, response)
      }
    }
    return notified
  }

  notifyMenuUpdate(restaurantCode, { version, uploadedAt }) {
    if (version === undefined || version === null) {
      throw new TypeError('Menu update events require a version.')
    }
    return this.notify(restaurantCode, 'menu_updated', { version, uploadedAt })
  }

  notifySubscriptionChange(restaurantCode, { status }) {
    if (status !== 'active' && status !== 'inactive') {
      throw new TypeError('Subscription status must be active or inactive.')
    }
    return this.notify(restaurantCode, 'subscription_changed', { status })
  }
}

export const sseService = new SseService()

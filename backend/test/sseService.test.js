import test from 'node:test'
import assert from 'node:assert/strict'
import { SseService } from '../src/services/sseService.js'

test('menu notifications only reach clients subscribed to that restaurant code', () => {
  const service = new SseService()
  const firstRestaurantEvents = []
  const secondRestaurantEvents = []
  service.addClient('REST001', { write: (event) => firstRestaurantEvents.push(event) })
  service.addClient('REST002', { write: (event) => secondRestaurantEvents.push(event) })

  const delivered = service.notifyMenuUpdate('REST001', {
    version: 2,
    uploadedAt: '2026-12-02T00:00:00.000Z',
  })

  assert.equal(delivered, 1)
  assert.match(firstRestaurantEvents[0], /event: menu_updated/)
  assert.match(firstRestaurantEvents[0], /"version":2/)
  assert.deepEqual(secondRestaurantEvents, [])
})

test('subscription events are isolated and only accept active or inactive status', () => {
  const service = new SseService()
  const events = []
  service.addClient('REST001', { write: (event) => events.push(event) })

  service.notifySubscriptionChange('REST001', { status: 'inactive' })
  assert.match(events[0], /event: subscription_changed/)
  assert.match(events[0], /"status":"inactive"/)
  assert.throws(
    () => service.notifySubscriptionChange('REST001', { status: 'paused' }),
    /must be active or inactive/,
  )
})

test('removing the final subscriber clears its restaurant channel', () => {
  const service = new SseService()
  const response = { write() {} }
  service.addClient('REST001', response)
  service.removeClient('REST001', response)

  assert.equal(service.notifyMenuUpdate('REST001', { version: 1 }), 0)
  assert.equal(service.clientsByRestaurant.has('REST001'), false)
})

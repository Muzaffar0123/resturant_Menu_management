import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import displayRoutes from '../src/routes/display.js'

async function listen(app) {
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const address = server.address()
  return { server, url: `http://127.0.0.1:${address.port}` }
}

test('SSE route sends no-cache headers and the initial connected event', async (context) => {
  const app = express()
  app.use('/api/display', displayRoutes)
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(`${url}/api/display/REST991/stream`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/event-stream/)
  assert.match(response.headers.get('cache-control'), /no-cache/)
  assert.equal(response.headers.get('x-accel-buffering'), 'no')

  const reader = response.body.getReader()
  const { value } = await reader.read()
  assert.match(new TextDecoder().decode(value), /event: connected/)
  await reader.cancel()
})

test('SSE route rejects invalid restaurant codes', async (context) => {
  const app = express()
  app.use('/api/display', displayRoutes)
  const { server, url } = await listen(app)
  context.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(`${url}/api/display/not-a-code/stream`)
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'Invalid restaurant code.' })
})

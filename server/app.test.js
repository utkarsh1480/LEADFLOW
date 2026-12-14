import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { createApp } from './app.js'
import { fixture } from '../client/fixture.js'

const hook = '/api/webhook/leads'
const api = '/v1/campaigns'
const list = '/api/campaigns'
const payload = {
  phone_number: '+12025550100',
  start: false,
  leads: [{ name: 'Aarav Mehta', mobile: '+12025550101' }],
}

async function setup(t, path, demo = true) {
  const app = createApp(path, demo)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    if (app.locals.db.isOpen) app.locals.db.close()
  })
  return async (route = hook, body = route === hook ? fixture() : null, scenario = '') => {
    const response = await fetch(
      'http://127.0.0.1:' + server.address().port + route,
      body
        ? {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'X-Demo': scenario },
            body: JSON.stringify(body),
          }
        : {},
    )
    return { code: response.status, body: response.status === 404 ? null : await response.json() }
  }
}

test('creates campaign, normalizes duplicates and counts opt-outs once', async (t) => {
  const send = await setup(t)
  const { code, body } = await send()
  assert.equal(code, 201)
  assert.equal(body.result, 'created')
  const { total, eligible, duplicates, optedOut, id } = body.campaign
  assert.deepEqual([total, eligible, duplicates, optedOut], [10, 6, 2, 2])
  const { rows } = (await send(list + '/' + id)).body
  assert.equal(rows[4].mobile, rows[0].mobile)
  assert.equal(rows[4].reason, 'Duplicate')
  assert.equal(rows[2].reason, 'Opted out')
})
test('conflicting consent excludes both records in either order', async (t) => {
  const send = await setup(t)
  const leads = fixture().leads.filter((l) => l.name === 'Maya Chen')
  for (const pair of [leads, [...leads].reverse()]) {
    const { body, code } = await send(hook, { leads: pair })
    assert.equal(code, 400)
    assert.equal(body.eligible, 0)
    assert.equal(body.optedOut, 1)
  }
  assert.deepEqual((await send(list)).body, [])
})
test('invalid mobile and empty leads are rejected', async (t) => {
  const send = await setup(t)
  const input = fixture()
  input.leads[0].mobile = '123'
  assert.equal((await send(hook, input)).body.issues[0].field, 'leads.0.mobile')
  assert.equal((await send(hook, { leads: [] })).code, 400)
})
test('repeat and reordered batches reuse ID, different payload conflicts', async (t) => {
  const send = await setup(t)
  const first = await send()
  for (const input of [fixture(), { leads: fixture().leads.reverse() }]) {
    const result = await send(hook, input)
    assert.equal(result.body.result, 'reused')
    assert.equal(result.body.campaign.id, first.body.campaign.id)
  }
  assert.equal((await send(hook, fixture(true))).code, 409)
})
test('simultaneous deliveries insert once', async (t) => {
  const send = await setup(t)
  const responses = await Promise.all(Array.from({ length: 12 }, () => send()))
  assert.equal(responses.filter((r) => r.code === 201).length, 1)
  assert.equal(new Set(responses.map((r) => r.body.campaign.id)).size, 1)
  assert.equal((await send(list)).body.length, 1)
})
test('failure leaves queue intact and isolated retry succeeds', async (t) => {
  const send = await setup(t)
  await send()
  assert.equal((await send(hook, fixture(true), 'fail')).code, 503)
  assert.equal((await send(list)).body.length, 1)
  assert.equal((await send(hook, fixture(true), 'retry')).code, 201)
  assert.equal((await send(list)).body.length, 2)
  await send('/api/demo/reset', {})
  assert.deepEqual((await send(list)).body, [])
})
test('mock contract returns pending and never starts', async (t) => {
  const send = await setup(t)
  for (const [route, input] of [
    [hook, fixture()],
    [api, payload],
  ]) {
    assert.equal((await send(route, { ...input, start: true })).code, 422)
  }
  assert.equal((await send(api, { ...payload, leads: [] })).code, 400)
  assert.equal((await send(api, payload, 'fail')).code, 503)
  const result = await send(api, payload)
  assert.equal(result.code, 201)
  const c = result.body.data.campaign
  assert.deepEqual(
    [c.status, c.started, c.started_at, c.leads_submitted],
    ['pending', false, null, 1],
  )
})
test('production disables demo controls', async (t) => {
  const send = await setup(t, undefined, false)
  assert.equal((await send(api, payload, 'fail')).code, 201)
  assert.equal((await send('/api/demo/reset', {})).code, 404)
})
test('another app instance reads persistent SQLite data', async (t) => {
  const dir = mkdtempSync(tmpdir() + '/leadflow-')
  const path = dir + '/test.sqlite'
  try {
    const a = await setup(t, path)
    const first = await a()
    const b = await setup(t, path)
    assert.equal((await b()).body.campaign.id, first.body.campaign.id)
  } finally {
    rmSync(dir, { recursive: true })
  }
})

test('production reports demo controls disabled and allows only the configured browser origin', async t => {
  const origin = 'https://example.vercel.app'
  const app = createApp(':memory:', false, origin)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    app.locals.db.close()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  const health = await fetch(base + '/api/health', { headers: { origin } })
  assert.equal(health.headers.get('access-control-allow-origin'), origin)
  assert.deepEqual(await health.json(), { ok: true, demo: false })
  const preflight = await fetch(base + hook, {
    method: 'OPTIONS',
    headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  })
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
  const other = await fetch(base + list, { headers: { origin: 'https://other.example' } })
  assert.equal(other.headers.get('access-control-allow-origin'), null)
})

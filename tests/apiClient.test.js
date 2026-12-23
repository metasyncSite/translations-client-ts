import { test } from 'node:test'
import assert from 'node:assert/strict'

import { pushLocale, fetchJson, resolveRequestOptions } from '../dist/apiClient.js'

async function withFetch(impl, run) {
  const original = globalThis.fetch
  globalThis.fetch = impl

  try {
    await run()
  } finally {
    globalThis.fetch = original
  }
}

function withEnv(values, run) {
  const saved = {}

  for (const [key, value] of Object.entries(values)) {
    saved[key] = process.env[key]

    if (value === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = value
    }
  }

  try {
    return run()
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  }
}

const params = { url: 'https://tm.test', token: 't', locale: 'en', groups: { site: { a: 'A' } } }

test('requests default to a 300 second timeout and 2 attempts', () => {
  withEnv({ TRANSLATIONS_TIMEOUT: undefined, TRANSLATIONS_RETRIES: undefined }, () => {
    assert.deepEqual(resolveRequestOptions(), { timeoutSeconds: 300, attempts: 2 })
  })
})

test('env variables override the defaults and explicit options override env', () => {
  withEnv({ TRANSLATIONS_TIMEOUT: '120', TRANSLATIONS_RETRIES: '4' }, () => {
    assert.deepEqual(resolveRequestOptions(), { timeoutSeconds: 120, attempts: 4 })
    assert.deepEqual(resolveRequestOptions({ timeoutSeconds: 10, attempts: 1 }), { timeoutSeconds: 10, attempts: 1 })
  })
})

test('every request carries an abort signal for the timeout', async () => {
  let signal

  await withFetch(
    async (_url, init) => {
      signal = init.signal

      return new Response(JSON.stringify({ new: 0, updated: 0, total: 1 }), { status: 200 })
    },
    () => pushLocale(params),
  )

  assert.ok(signal instanceof AbortSignal)
})

test('a network error is retried and the second attempt succeeds', async () => {
  let calls = 0

  await withFetch(
    async () => {
      calls++

      if (calls === 1) {
        throw new TypeError('fetch failed')
      }

      return new Response(JSON.stringify({ new: 1, updated: 0, total: 1 }), { status: 200 })
    },
    async () => {
      const result = await pushLocale({ ...params, attempts: 2 })
      assert.equal(result.new, 1)
    },
  )

  assert.equal(calls, 2)
})

test('a timeout is reported in seconds after all attempts', async () => {
  let calls = 0

  await withFetch(
    async () => {
      calls++
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    },
    () =>
      assert.rejects(pushLocale({ ...params, attempts: 2, timeoutSeconds: 30 }), {
        message: 'request timed out after 30s (after 2 attempts)',
      }),
  )

  assert.equal(calls, 2)
})

test('HTTP errors are not retried', async () => {
  let calls = 0

  await withFetch(
    async () => {
      calls++

      return new Response('{"message":"Server Error"}', { status: 500 })
    },
    () => assert.rejects(fetchJson('https://tm.test/api/v1/languages', 't', { attempts: 3 }), { message: /^HTTP 500/ }),
  )

  assert.equal(calls, 1)
})

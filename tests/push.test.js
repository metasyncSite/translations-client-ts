import { test } from 'node:test'
import assert from 'node:assert/strict'

import { pushLocale } from '../dist/apiClient.js'
import { summarizePush, formatPushSummary } from '../dist/pushSummary.js'

const BATCH = '0b9d1c1e-6f1a-4a53-9a39-3d1f1c5b7a10'

async function withFakeFetch(run) {
  const original = globalThis.fetch
  const requests = []

  globalThis.fetch = async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) })

    return new Response(JSON.stringify({ new: 0, updated: 0, total: 1 }), { status: 200 })
  }

  try {
    await run(requests)
  } finally {
    globalThis.fetch = original
  }
}

test('pushLocale sends the batch id so locales are grouped into one push', async () => {
  await withFakeFetch(async (requests) => {
    await pushLocale({ url: 'https://tm.test/', token: 't', locale: 'en', groups: { site: { a: 'A' } }, batch: BATCH })

    assert.equal(requests[0].url, 'https://tm.test/api/v1/import')
    assert.equal(requests[0].body.batch, BATCH)
  })
})

test('pushLocale omits the batch field when none is given', async () => {
  await withFakeFetch(async (requests) => {
    await pushLocale({ url: 'https://tm.test', token: 't', locale: 'en', groups: { site: { a: 'A' } } })

    assert.equal('batch' in requests[0].body, false)
  })
})

test('a key new in several locales is listed once', () => {
  const summary = summarizePush([
    { new: 2, updated: 0, total: 2, new_keys: ['site.title', 'site.intro'], new_keys_total: 2, history_url: 'https://tm.test/imports/1' },
    { new: 1, updated: 0, total: 2, new_keys: ['site.title'], new_keys_total: 1, history_url: 'https://tm.test/imports/1' },
  ])

  assert.deepEqual(summary, {
    newKeys: ['site.title', 'site.intro'],
    hiddenCount: 0,
    historyUrl: 'https://tm.test/imports/1',
  })
})

test('keys the server counted but did not list are reported as hidden', () => {
  const summary = summarizePush([{ new: 250, updated: 0, total: 250, new_keys: ['site.a'], new_keys_total: 250 }])

  assert.equal(summary.hiddenCount, 249)
  assert.deepEqual(formatPushSummary(summary), ['', 'New keys:', '  + site.a', '  … and 249 more'])
})

test('output is capped and counts the keys left out', () => {
  const lines = formatPushSummary({ newKeys: ['a', 'b', 'c'], hiddenCount: 0, historyUrl: 'https://tm.test/imports/1' }, 2)

  assert.deepEqual(lines, [
    '',
    'New keys:',
    '  + a',
    '  + b',
    '  … and 1 more',
    '',
    'See everything this push changed: https://tm.test/imports/1',
  ])
})

test('a server without import history prints nothing extra', () => {
  const summary = summarizePush([{ new: 3, updated: 1, total: 10 }])

  assert.deepEqual(formatPushSummary(summary), [])
})

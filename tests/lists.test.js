import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { flatten } from '../dist/langReader.js'
import { shapeOf, unflatten, writeFlatLocale, writeGroupedLocale } from '../dist/langWriter.js'

test('a list is a key per item', () => {
  assert.deepEqual(flatten({ steps: ['A, with a comma', 'B'], faq: [{ q: 'Q', a: 'A' }] }), {
    'steps.0': 'A, with a comma',
    'steps.1': 'B',
    'faq.0.q': 'Q',
    'faq.0.a': 'A',
  })
})

test('lists survive a round trip, nested, empty and longer than ten items', () => {
  const data = {
    faq: [{ q: 'Q1', a: ['A1', 'B1'] }, { q: 'Q2', a: ['A2'] }],
    table: [['a', 'b'], ['c', 'd']],
    long: Array.from({ length: 12 }, (_, i) => `item ${i}`),
    none: [],
  }
  // the server may answer in any order
  const shuffled = Object.fromEntries(Object.entries(flatten(data)).reverse())

  assert.deepEqual(unflatten(shuffled, shapeOf([data])), data)
})

test('numbers are keys of an object unless a file has a list there', () => {
  const flat = { 'steps.0': 'A', 'steps.1': 'B' }

  assert.deepEqual(unflatten(flat), { steps: { 0: 'A', 1: 'B' } })
  assert.deepEqual(unflatten(flat, shapeOf([{ steps: { 0: 'a' } }])), { steps: { 0: 'A', 1: 'B' } })
  // an item missing in the middle: a list would shift the rest
  assert.deepEqual(unflatten({ 'steps.0': 'A', 'steps.2': 'C' }, shapeOf([{ steps: ['a'] }])), {
    steps: { 0: 'A', 2: 'C' },
  })
})

test('the string an older version pushed for a list does not replace its items', () => {
  const shape = shapeOf([{ steps: ['a', 'b'] }])

  for (const flat of [
    { steps: 'A,B', 'steps.0': 'A', 'steps.1': 'B' },
    { 'steps.0': 'A', 'steps.1': 'B', steps: 'A,B' },
  ]) {
    assert.deepEqual(unflatten(flat, shape), { steps: ['A', 'B'] })
  }
})

test('a sentence used as a key is not split, a nested key with a space still is', () => {
  const sentences = { 'Saved. Go on.': 'Збережено.', 'Done.': 'Готово.', 'Wait...': 'Чекай...' }

  assert.deepEqual(unflatten(sentences), sentences)
  assert.deepEqual(unflatten({ 'auth.log in': 'x' }), { auth: { 'log in': 'x' } })
  // nothing but a file can tell this one
  assert.deepEqual(unflatten({ 'Open app.js': 'x' }, shapeOf([{ 'Open app.js': '' }])), {
    'Open app.js': 'x',
  })
})

test('a locale takes its lists from another locale’s file, in both layouts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shape-'))

  try {
    mkdirSync(join(dir, 'uk'))
    writeFileSync(join(dir, 'uk', 'site.json'), '{"steps":["а","б"]}')
    writeGroupedLocale(dir, 'en', { site: { 'steps.0': 'A', 'steps.1': 'B' }, other: { 'x.0': 'X' } })
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'en', 'site.json'), 'utf8')), { steps: ['A', 'B'] })
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'en', 'other.json'), 'utf8')), { x: { 0: 'X' } })

    writeFileSync(join(dir, 'uk.json'), '{"steps":["а","б"]}')
    writeFlatLocale(dir, 'en', { _json: { 'steps.0': 'A', 'steps.1': 'B' } })
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8')), { steps: ['A', 'B'] })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

function pull(url, dir, ...args) {
  return new Promise((done) => {
    execFile(
      process.execPath,
      [resolve('dist/bin/pull.js'), '--url', url, '--token', 't', '--path', dir, ...args],
      { cwd: dir },
      (error, stdout, stderr) => done({ code: error?.code ?? 0, stdout, stderr }),
    )
  })
}

test('pull leaves the skipped locales alone', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pull-'))
  const server = createServer((req, res) => {
    const data = req.url.endsWith('/languages')
      ? [{ code: 'uk' }, { code: 'en' }]
      : { site: { 'steps.0': 'One', 'steps.1': 'Two' } }
    res.setHeader('Content-Type', 'application/json').end(JSON.stringify({ data }))
  })
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
  const url = `http://127.0.0.1:${server.address().port}`

  try {
    assert.equal((await pull(url, dir, '--skip-locale', 'uk')).code, 0)
    assert.equal(existsSync(join(dir, 'uk')), false)
    assert.deepEqual(JSON.parse(readFileSync(join(dir, 'en', 'site.json'), 'utf8')), {
      steps: { 0: 'One', 1: 'Two' },
    })
    assert.equal((await pull(url, dir, '--skip-locale')).code, 1)
    assert.equal((await pull(url, dir, '--skip-locale', 'uk,en')).code, 1)
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

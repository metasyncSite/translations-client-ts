import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** A Translation Manager that keeps what is pushed to it */
async function withManager(run) {
  const store = {}
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (part) => (body += part))
    req.on('end', () => {
      const answer = (data) => res.end(JSON.stringify(data))
      if (req.method === 'POST') {
        const { locale, groups } = JSON.parse(body)
        store[locale] = { ...store[locale], ...groups }
        return answer({ new: 0, updated: 0, total: 1 })
      }
      if (req.url.endsWith('/languages')) return answer({ data: Object.keys(store).map((code) => ({ code })) })
      return answer({ data: store[req.url.match(/translations\/(\w+)/)[1]] })
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const dir = mkdtempSync(join(tmpdir(), 'tm-prefix-'))
  const url = `http://127.0.0.1:${server.address().port}`
  const cli = (name, path, args = [], env = {}) =>
    new Promise((resolve) => {
      execFile(
        process.execPath,
        [new URL(`../dist/bin/${name}.js`, import.meta.url).pathname, '--url', url, '--token', 't', '--path', path, ...args],
        { cwd: dir, env: { ...process.env, ...env } },
        (error, stdout, stderr) => resolve({ code: error?.code ?? 0, out: stdout + stderr }),
      )
    })
  try {
    await run({ store, dir, cli })
  } finally {
    server.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

const write = (path, data) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify(data))
}
const read = (path) => JSON.parse(readFileSync(path, 'utf8'))

test('two applications in one project each pull their own files', async () => {
  await withManager(async ({ store, dir, cli }) => {
    write(join(dir, 'app/en/menu.json'), { open: 'Open' })
    write(join(dir, 'site/en/menu.json'), { open: 'Read' })
    write(join(dir, 'api/en.json'), { 'Saved. Go on.': 'Saved.' })

    assert.equal((await cli('push', 'app', ['--prefix', 'app-'])).code, 0)
    assert.equal((await cli('push', 'site', [], { TRANSLATIONS_PREFIX: 'site-' })).code, 0)
    assert.equal((await cli('push', 'api')).code, 0)
    assert.deepEqual(Object.keys(store.en).sort(), ['_json', 'app-menu', 'site-menu'])

    store.en['app-menu'].open = 'Open it'
    assert.equal((await cli('pull', 'app', ['--prefix=app-'])).code, 0)
    assert.deepEqual(read(join(dir, 'app/en/menu.json')), { open: 'Open it' })
    assert.equal(existsSync(join(dir, 'app/en/site-menu.json')), false)
    assert.equal(existsSync(join(dir, 'app/en.json')), false)
    assert.deepEqual(read(join(dir, 'site/en/menu.json')), { open: 'Read' })
  })
})

test('the flat layout takes a prefix too', async () => {
  await withManager(async ({ store, dir, cli }) => {
    write(join(dir, 'app/en.json'), { open: 'Open' })
    await cli('push', 'app', ['--prefix', 'app-'])
    store.en['site-menu'] = { stranger: 'x' }

    assert.equal((await cli('pull', 'app', ['--prefix', 'app-'])).code, 0)
    assert.deepEqual(read(join(dir, 'app/en.json')), { open: 'Open' })
  })
})

test('a prefix nobody pushed with fails and leaves the files alone', async () => {
  await withManager(async ({ dir, cli }) => {
    write(join(dir, 'app/en.json'), { open: 'Open' })
    await cli('push', 'app', ['--prefix', 'app-'])

    const { code, out } = await cli('pull', 'app', ['--prefix', 'wrong-'])
    assert.equal(code, 1)
    assert.match(out, /no groups with the prefix "wrong-"/)
    assert.deepEqual(read(join(dir, 'app/en.json')), { open: 'Open' })

    assert.equal((await cli('pull', 'app', ['--prefix'])).code, 1)
    assert.equal((await cli('push', 'app', ['--prefix'])).code, 1)
  })
})

test('without a prefix every group is pulled, as before', async () => {
  await withManager(async ({ store, dir, cli }) => {
    write(join(dir, 'app/en/menu.json'), { open: 'Open' })
    await cli('push', 'app')
    store.en['app-other'] = { a: 'A' }

    assert.equal((await cli('pull', 'app')).code, 0)
    assert.deepEqual(read(join(dir, 'app/en/app-other.json')), { a: 'A' })
  })
})

# Translations Client for JavaScript & TypeScript

[![npm](https://img.shields.io/npm/v/@metasyncsite/translations-client-ts)](https://www.npmjs.com/package/@metasyncsite/translations-client-ts)

`@metasyncsite/translations-client-ts` is a TypeScript client for pushing and pulling i18n translations to/from the Translation Manager. Works with any Node.js project: Vue, React, Next.js, Nuxt, etc.

Translations themselves are edited in the Translation Manager UI — **[translation.metasync.site](https://translation.metasync.site/)**. Translators work there, this package moves the result in and out of your `locales/` directory. No hosting required to try it.

<p align="center">
  <img src="docs/flow.svg" alt="translations-push sends your locale keys to the Translation Manager, translators and AI fill in the other languages, translations-pull writes the finished files back into your locales directory" width="900">
</p>

---

## Requirements

- Node.js >= 18
- TypeScript >= 5.0 (dev dependency)

---

## Installation

```bash
npm install @metasyncsite/translations-client-ts
# or
pnpm add @metasyncsite/translations-client-ts
# or
yarn add @metasyncsite/translations-client-ts
```

---

## Local Installation (without npm registry)

For working against an unreleased build — a fix you are testing, or a fork — there are
three options:

### Option 1 — file path in package.json (recommended)

Build the package first, then reference it by path in your project's `package.json`:

```json
{
  "dependencies": {
    "@metasyncsite/translations-client-ts": "file:../path/to/translations-client-node-ts"
  }
}
```

Then run:

```bash
npm install
# or
pnpm install
```

> The path must point to the package root (where `package.json` lives). Use a relative or absolute path.

---

### Option 2 — npm pack (portable tarball)

Build and pack the package into a `.tgz` file, then install that file in any project:

```bash
# Inside the package directory
cd packages/translations-client-node-ts
npm run build
npm pack
# → creates metasyncsite-translations-client-ts-1.0.0.tgz
```

Then install the tarball in your project:

```bash
npm install /path/to/metasyncsite-translations-client-ts-1.0.0.tgz
# or
pnpm add /path/to/metasyncsite-translations-client-ts-1.0.0.tgz
```

> Good when you want to share the package without a registry — just copy the `.tgz` file.

---

### Option 3 — npm link (symlink, for active development)

Use this when you're actively editing the package and want changes to reflect immediately:

```bash
# 1. Inside the package directory — register a global symlink
cd packages/translations-client-node-ts
npm run build
npm link

# 2. Inside your consuming project — link to it
cd /path/to/your-project
npm link @metasyncsite/translations-client-ts
```

To unlink when done:

```bash
# Inside your project
npm unlink @metasyncsite/translations-client-ts

# Inside the package directory
npm unlink
```

> With `npm link`, you must re-run `npm run build` (or `npm run dev` for watch mode) after each source change.

---

## Build (if working from source)

```bash
cd packages/translations-client-node-ts
npm install
npm run build   # compiles src/ → dist/
```

---

## Configuration

The client reads credentials from environment variables or CLI flags.

### Environment variables

Add to your project's `.env`:

```env
TRANSLATIONS_URL=https://translations.example.com
TRANSLATIONS_TOKEN=your-api-token
TRANSLATIONS_LOCALES_PATH=src/locales   # optional, default: src/locales
TRANSLATIONS_PREFIX=app-                # optional, see "Several applications in one project"
TRANSLATIONS_TIMEOUT=300                # optional, seconds per request
TRANSLATIONS_RETRIES=2                  # optional, attempts per request on connection errors and timeouts
```

A locale that fails (HTTP error, timeout or connection error) is reported and skipped; the
other locales are still processed, and the command exits `1` listing the failed locales.
HTTP errors are not retried. Imports are idempotent, so a retried push does not duplicate keys.

---

## CLI Usage

After installing the package, two CLI commands are available:

### Push (upload local translations → Translation Manager)

```bash
npx translations-push
```

With explicit flags:

```bash
npx translations-push \
  --url https://translations.example.com \
  --token your-api-token \
  --path src/locales \
  --locale en \          # push only this locale (optional)
  --prefix app- \        # put before the names of the groups (optional)
  --overwrite true \     # overwrite existing keys (default: true)
  --dry-run \            # preview without sending
  --timeout 300 \        # seconds per request (default: 300)
  --retries 2 \          # attempts on connection errors (default: 2)
  --exclude i18n.json,test.json  # comma-separated files to skip
```

After a push the command lists the keys that were new and links to the page in the
Translation Manager that shows everything the push added or changed:

```
Done. Total: 523 keys — 2 new, 0 updated.

New keys:
  + site.reviews
  + site.hero_title

See everything this push changed: https://translations.example.com/translations/…/imports/…
```

### Pull (download translations from Translation Manager → local files)

```bash
npx translations-pull
```

With explicit flags:

```bash
npx translations-pull \
  --url https://translations.example.com \
  --token your-api-token \
  --path src/locales \
  --locale de \          # pull only this locale (optional)
  --skip-locale uk \     # leave these locales' files alone, comma-separated (optional)
  --prefix app- \        # pull only the groups with this prefix (optional)
  --layout grouped \     # force layout: flat | grouped (optional, auto-detected)
  --timeout 300 \        # seconds per request (default: 300)
  --retries 2 \          # attempts on connection errors (default: 2)
  --dry-run              # preview without writing files
```

### Add to package.json scripts

```json
{
  "scripts": {
    "translations:push": "translations-push",
    "translations:pull": "translations-pull"
  }
}
```

---

## Exit codes

Both commands are meant to run in CI and deploy steps, so they only exit `0` when the
work they were asked to do actually happened:

| Situation | Exit code |
|---|---|
| Everything pushed / pulled | `0` |
| A locale failed to fetch, write or upload | `1`, and the locale is named |
| `--locale=xx` names a locale that does not exist | `1` |
| Push finds no locale files at `--path` | `1` |
| Credentials missing | `1` |

A locale that fails does not abort the run — the remaining locales are still processed,
and the failures are listed together at the end.

---

## Write safety

Pull writes each file to a temporary name and renames it into place. `rename()` within a
directory is atomic, so an interrupted pull leaves the previous file intact instead of a
truncated one that no longer parses.

Locale codes and group names arrive in the API response and become path segments, so they
are validated before use: anything containing a path separator, or equal to `.` or `..`,
is refused rather than written outside your locales directory.

---

## Testing

```bash
npm test   # builds, then runs node --test
```

---

## Locale Layouts

The client auto-detects which layout your project uses:

| Layout | Structure | Example |
|--------|-----------|---------|
| `flat` | One JSON file per locale | `locales/en.json`, `locales/de.json` |
| `grouped` | One subdirectory per locale | `locales/en/auth.json`, `locales/de/auth.json` |

### Several applications in one project

Give each application a prefix of its own, the same for push and pull:

```bash
npx translations-push --path apps/web/locales --prefix app-     # auth.json → group app-auth
npx translations-pull --path apps/web/locales --prefix app-     # app-auth → auth.json, nothing else
```

No prefix may be the beginning of another one (`app-` and `app-admin-`): the shorter one takes
the groups of both. An application without a prefix pulls every group of the project.

### Lists and sentence keys

A list is pushed as a key per item: `{ "steps": ["A", "B"] }` → `steps.0`, `steps.1`.

Pull writes it back as a list where a local file of any locale has a list in that place, so
keep the source language's files in the project. Otherwise, or when an item is missing in the
middle, the result is an object, `{ "0": "A", "1": "B" }`.

A key that is a sentence (`"Saved. Go on."`, as in Laravel's JSON files) is not split at its
dots: when a local file has that key, or when a dot ends it or is followed by a space.

---

## Programmatic API

Import and use the client functions directly in TypeScript:

```ts
import {
  readLocales,
  detectLayout,
  pushLocale,
  writeGroupedLocale,
  writeFlatLocale,
} from '@metasyncsite/translations-client-ts'

import type {
  LocaleData,
  LocaleGroups,
  PushLocaleParams,
  PushResult,
} from '@metasyncsite/translations-client-ts'

// Read all locales from disk
const locales: LocaleData[] = readLocales('./src/locales')

// Push a single locale
const result: PushResult = await pushLocale({
  url: 'https://translations.example.com',
  token: 'your-api-token',
  locale: 'en',
  groups: locales[0].groups,
  overwrite: true,
})

console.log(`${result.new} new, ${result.updated} updated, ${result.total} total`)

// Detect layout
const layout = detectLayout('./src/locales')  // 'flat' | 'grouped' | null

// Write pulled translations to disk
const groups: LocaleGroups = { auth: { 'login': 'Login', 'logout': 'Logout' } }
writeGroupedLocale('./src/locales', 'en', groups)
```

---

## API Reference

### `readLocales(localesPath, excludeFiles?)`

Auto-detects layout and reads all locale files.

| Param | Type | Description |
|-------|------|-------------|
| `localesPath` | `string` | Absolute or relative path to locales directory |
| `excludeFiles` | `string[]` | Filenames to skip (e.g. `['index.json']`) |

Returns: `LocaleData[]`

---

### `detectLayout(localesPath)`

Returns `'flat'`, `'grouped'`, or `null` if the directory doesn't exist or is empty.

---

### `pushLocale(params)`

Pushes one locale's groups to the Translation Manager API.

| Param | Type | Default |
|-------|------|---------|
| `url` | `string` | — |
| `token` | `string` | — |
| `locale` | `string` | — |
| `groups` | `LocaleGroups` | — |
| `overwrite` | `boolean` | `true` |
| `batch` | `string` (UUID) | — |

Pass the same `batch` for every locale of one push so the Translation Manager records them
as a single entry in its import history. `translations-push` does this for you.

Returns: `Promise<PushResult>`

---

### `writeGroupedLocale(localesPath, locale, groups)`

Writes translations in grouped layout (`locales/{locale}/{group}.json`).  
The special `_json` group is written as `locales/{locale}.json`.

Returns: `string[]` — paths of written files.

---

### `writeFlatLocale(localesPath, locale, groups)`

Merges all groups and writes `locales/{locale}.json`.

Returns: `string[]` — paths of written files.

---

### `assertSafeSegment(segment, kind)`

Throws if `segment` cannot be used as a single path segment — empty, `.`, `..`, or
containing `/`, `\\` or a null byte. Returns the segment unchanged otherwise. Used
internally on locale codes and group names before they reach the filesystem.

---

### `unflatten(flat)`

Converts dot-notation keys back to a nested object.

```ts
unflatten({ 'auth.login': 'Login' })
// → { auth: { login: 'Login' } }
```

---

## Types

All exported types are available from the main entry point:

```ts
import type {
  FlatKeys,        // Record<string, string>
  LocaleGroups,    // Record<string, FlatKeys>
  LocaleLayout,    // 'flat' | 'grouped'
  LocaleData,      // { locale: string, groups: LocaleGroups }
  PushLocaleParams,
  PushResult,      // { new, updated, total, batch?, new_keys?, new_keys_total?, history_url? }
  PullOptions,
  PushOptions,
} from '@metasyncsite/translations-client-ts'
```

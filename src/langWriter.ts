import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, dirname } from 'node:path'
import type { FlatKeys, LocaleGroups } from './types.js'

/**
 * What the flat keys cannot tell by themselves, read from the locale files on disk.
 *
 * 'steps.0' is an item of a list or a key '0' of an object, and 'A. B' is a sentence or a
 * path. Without a file that says so, a key is read as a path of objects.
 */
export interface LocaleShape {
  /** Paths that hold a list, numbers in them as `*`: 'steps', 'faq.*.answers' */
  lists: ReadonlySet<string>
  /** Top-level keys with a dot in them, as they are */
  wholeKeys: ReadonlySet<string>
}

const NO_SHAPE: LocaleShape = { lists: new Set(), wholeKeys: new Set() }

const shapeKey = (path: readonly string[]): string =>
  path.map((part) => (/^\d+$/.test(part) ? '*' : part)).join('.')

/** The shape of some parsed locale files; a list in any of them is a list in all */
export function shapeOf(files: readonly unknown[]): LocaleShape {
  const lists = new Set<string>()
  const wholeKeys = new Set<string>()

  const walk = (value: unknown, path: string[]): void => {
    if (value === null || typeof value !== 'object') {
      return
    }

    if (Array.isArray(value)) {
      lists.add(shapeKey(path))
    }

    for (const [key, inner] of Object.entries(value)) {
      if (path.length === 0 && key.includes('.')) {
        wholeKeys.add(key)
      }

      walk(inner, [...path, key])
    }
  }

  for (const file of files) {
    walk(file, [])
  }

  return { lists, wholeKeys }
}

/**
 * The path a flat key stands for: 'auth.login' → ['auth', 'login'].
 *
 * Laravel's JSON files use whole sentences as keys ('Saved. Go on.'). Their dots separate
 * nothing: such a key is kept whole when a local file has it, or when the dot ends the key
 * or is followed by a space, which no nested key has.
 */
function keyPath(key: string, shape: LocaleShape): string[] {
  const parts = key.split('.')
  const sentence = shape.wholeKeys.has(key) || parts.some((part) => part === '' || /^\s/.test(part))

  return sentence ? [key] : parts
}

/** Turn the objects that stand where the shape has a list back into lists */
function restoreLists(value: unknown, path: string[], shape: LocaleShape): unknown {
  const isList = shape.lists.has(shapeKey(path))

  if (isList && value === '') {
    // how an empty list is pushed
    return []
  }

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return value
  }

  const object = value as Record<string, unknown>

  for (const key of Object.keys(object)) {
    object[key] = restoreLists(object[key], [...path, key], shape)
  }

  // Integer-like keys come first and in ascending order. With a gap it stays an object:
  // a list would silently shift its items.
  return isList && Object.keys(object).every((key, index) => key === String(index))
    ? Object.values(object)
    : object
}

/**
 * Restore dot-notation flat keys back to a nested object.
 * { 'auth.login': 'Login' } → { auth: { login: 'Login' } }
 *
 * With a shape that has a list there, { 'steps.0': 'A', 'steps.1': 'B' } → { steps: ['A', 'B'] }
 */
export function unflatten(flat: FlatKeys, shape: LocaleShape = NO_SHAPE): Record<string, unknown> {
  const result: Record<string, unknown> = {}

  for (const [dotKey, value] of Object.entries(flat)) {
    const parts = keyPath(dotKey, shape)
    let cursor = result

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i]!

      if (typeof cursor[part] !== 'object' || cursor[part] === null) {
        cursor[part] = {}
      }

      cursor = cursor[part] as Record<string, unknown>
    }

    const last = parts[parts.length - 1]!

    // Versions before 1.3.0 pushed a list as one string, and the server may still have it
    // beside the items: the items win.
    if (typeof cursor[last] === 'object' && cursor[last] !== null && shape.lists.has(shapeKey(parts))) {
      continue
    }

    cursor[last] = value
  }

  for (const key of Object.keys(result)) {
    result[key] = restoreLists(result[key], [key], shape)
  }

  return result
}

/** Every locale's file of this name that is there and parses */
function localFiles(paths: readonly string[]): unknown[] {
  return paths.flatMap((path) => {
    try {
      return [JSON.parse(readFileSync(path, 'utf8')) as unknown]
    } catch {
      return []
    }
  })
}

/** The shape of the files that lie in the locales directory itself: en.json, uk.json */
const rootShape = (localesPath: string): LocaleShape =>
  shapeOf(
    localFiles(
      entriesOf(localesPath)
        .filter((name) => name.endsWith('.json'))
        .map((name) => join(localesPath, name)),
    ),
  )

const entriesOf = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : [])

/**
 * Reject a locale code or group name that would escape the locales directory.
 *
 * Both values come straight from the API response and are used to build a file path,
 * so a name like `../../package` would write outside the folder the caller chose.
 */
export function assertSafeSegment(segment: string, kind: string): string {
  if (segment === '' || segment === '.' || segment === '..') {
    return failSegment(segment, kind)
  }

  if (segment.includes('/') || segment.includes('\\') || segment.includes('\0')) {
    return failSegment(segment, kind)
  }

  return segment
}

function failSegment(segment: string, kind: string): never {
  throw new Error(`Refusing to write: ${kind} ${JSON.stringify(segment)} is not a safe path segment.`)
}

/**
 * Write a JSON file through a temporary file, then rename it into place.
 *
 * Locale files are read by the application at build or run time. A direct write that is
 * cut short — killed process, full disk — leaves a truncated file that no longer parses.
 * rename() within the same directory is atomic, so a reader sees the old file or the new
 * one, never half of either.
 */
function writeJson(filePath: string, data: Record<string, unknown>): void {
  const dir = dirname(filePath)

  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }

  const temporary = `${filePath}.${process.pid}.tmp`

  try {
    writeFileSync(temporary, JSON.stringify(data, null, 2) + '\n', 'utf8')
    renameSync(temporary, filePath)
  } catch (error) {
    try {
      unlinkSync(temporary)
    } catch {
      // The temporary file may never have been created; nothing to clean up.
    }

    throw error
  }
}

/**
 * Write translations for a single locale in grouped layout.
 *
 * Each group becomes its own file: locales/{locale}/{group}.json
 * The special `_json` group is written as locales/{locale}.json (root-level).
 */
export function writeGroupedLocale(
  localesPath: string,
  locale: string,
  groups: LocaleGroups,
): string[] {
  const written: string[] = []
  const safeLocale = assertSafeSegment(locale, 'locale')

  for (const [groupName, flatKeys] of Object.entries(groups)) {
    if (groupName === '_json') {
      const nested = unflatten(flatKeys, rootShape(localesPath))
      const filePath = join(localesPath, `${safeLocale}.json`)
      writeJson(filePath, nested)
      written.push(filePath)
    } else {
      const safeGroup = assertSafeSegment(groupName, 'group name')
      const siblings = entriesOf(localesPath).map((name) => join(localesPath, name, `${safeGroup}.json`))
      const nested = unflatten(flatKeys, shapeOf(localFiles(siblings)))
      const filePath = join(localesPath, safeLocale, `${safeGroup}.json`)
      writeJson(filePath, nested)
      written.push(filePath)
    }
  }

  return written
}

/**
 * Write translations for a single locale in flat layout.
 *
 * All groups are merged into a single locales/{locale}.json file.
 */
export function writeFlatLocale(
  localesPath: string,
  locale: string,
  groups: LocaleGroups,
): string[] {
  const merged: FlatKeys = {}

  for (const flatKeys of Object.values(groups)) {
    Object.assign(merged, flatKeys)
  }

  const nested = unflatten(merged, rootShape(localesPath))
  const filePath = join(localesPath, `${assertSafeSegment(locale, 'locale')}.json`)
  writeJson(filePath, nested)

  return [filePath]
}

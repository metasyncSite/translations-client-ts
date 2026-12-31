import type { LocaleGroups } from './types.js'

/**
 * Several applications in one project of the Translation Manager: each has its own prefix in
 * the names of its groups. 'auth.json' pushed with the prefix 'app-' is the group 'app-auth'.
 */
export function addGroupPrefix(groups: LocaleGroups, prefix: string): LocaleGroups {
  return Object.fromEntries(Object.entries(groups).map(([name, keys]) => [`${prefix}${name}`, keys]))
}

/** The groups that have the prefix, named without it; the other applications' ones are left out */
export function takeGroupPrefix(groups: LocaleGroups, prefix: string): LocaleGroups {
  if (prefix === '') {
    return groups
  }

  return Object.fromEntries(
    Object.entries(groups)
      .filter(([name]) => name.startsWith(prefix) && name.length > prefix.length)
      .map(([name, keys]) => [name.slice(prefix.length), keys]),
  )
}

/** The prefix of --prefix or TRANSLATIONS_PREFIX; throws for a flag without a value */
export function resolveGroupPrefix(flag: string | boolean | undefined): string {
  if (flag === true) {
    // Without it a pull would write every application's files into this one.
    throw new Error('--prefix needs a value, e.g. --prefix app-')
  }

  return typeof flag === 'string' ? flag : (process.env['TRANSLATIONS_PREFIX'] ?? '')
}

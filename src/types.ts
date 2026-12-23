/** Flat map of dot-notation keys to string values. */
export type FlatKeys = Record<string, string>

/** A locale's translations grouped by file/group name. */
export type LocaleGroups = Record<string, FlatKeys>

/** Detected directory layout of the locales folder. */
export type LocaleLayout = 'flat' | 'grouped'

/** A single locale's data as returned by readLocales(). */
export interface LocaleData {
  locale: string
  groups: LocaleGroups
}

/** Timeout and retry settings for a request to the Translation Manager. */
export interface RequestOptions {
  /** Seconds to wait for one request. Defaults to TRANSLATIONS_TIMEOUT, then 300. */
  timeoutSeconds?: number
  /**
   * Attempts per request when the connection fails or times out. HTTP errors are not
   * retried. Defaults to TRANSLATIONS_RETRIES, then 2. Imports are idempotent.
   */
  attempts?: number
}

/** Parameters for pushLocale(). */
export interface PushLocaleParams extends RequestOptions {
  /** Base URL of the Translation Manager (e.g. https://translations.example.com). */
  url: string
  /** API bearer token. */
  token: string
  /** Locale code, e.g. 'en', 'de'. */
  locale: string
  /** Translation groups to push. */
  groups: LocaleGroups
  /** When true, existing keys will be overwritten. Defaults to true. */
  overwrite?: boolean
  /**
   * UUID shared by every locale of one push, so the Translation Manager shows
   * them as a single entry in its import history. Omit to get an entry per call.
   */
  batch?: string
}

/** Response from the Translation Manager import endpoint. */
export interface PushResult {
  new: number
  updated: number
  total: number
  /** Batch id the import was recorded under. Absent on servers without import history. */
  batch?: string
  /** Keys this import created, as `group.key` (capped by the server). */
  new_keys?: string[]
  /** Number of keys created, including those beyond the cap of `new_keys`. */
  new_keys_total?: number
  /** Page in the Translation Manager listing everything this push changed. */
  history_url?: string
}

/** What one push added, collected over the locales it sent. */
export interface PushSummary {
  /** Unique new keys, in the order the server reported them. */
  newKeys: string[]
  /** New keys the server counted but did not list. */
  hiddenCount: number
  /** Link to the push in the import history, if the server has one. */
  historyUrl: string | null
}

/** Parameters for pullLocale() / the pull CLI. */
export interface PullOptions {
  /** Base URL of the Translation Manager. */
  url: string
  /** API bearer token. */
  token: string
  /** Absolute path to the locales directory. */
  localesPath: string
  /** Restrict pull to a single locale code. */
  locale?: string | null
  /** Force layout instead of auto-detecting. */
  layout?: LocaleLayout | null
  /** Dry-run: report what would be written without writing. */
  dryRun?: boolean
}

/** Parameters for pushAll() / the push CLI. */
export interface PushOptions {
  /** Base URL of the Translation Manager. */
  url: string
  /** API bearer token. */
  token: string
  /** Absolute path to the locales directory. */
  localesPath: string
  /** Restrict push to a single locale code. */
  locale?: string | null
  /** When true, existing keys will be overwritten. Defaults to true. */
  overwrite?: boolean
  /** Dry-run: report what would be sent without sending. */
  dryRun?: boolean
  /** JSON filenames to exclude from reading. */
  excludeFiles?: string[]
}
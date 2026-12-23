import type { PushLocaleParams, PushResult, RequestOptions } from './types.js'

const DEFAULT_TIMEOUT_SECONDS = 300
const DEFAULT_ATTEMPTS = 2
const RETRY_DELAY_MS = 1000

function positiveNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined
  }

  const parsed = typeof value === 'number' ? value : Number(value)

  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

/**
 * Timeout and attempts for one request: explicit options first, then
 * TRANSLATIONS_TIMEOUT (seconds) and TRANSLATIONS_RETRIES, then the defaults.
 */
export function resolveRequestOptions(options: RequestOptions = {}): Required<RequestOptions> {
  const timeoutSeconds =
    positiveNumber(options.timeoutSeconds) ??
    positiveNumber(process.env['TRANSLATIONS_TIMEOUT']) ??
    DEFAULT_TIMEOUT_SECONDS

  const attempts = Math.floor(
    positiveNumber(options.attempts) ??
      positiveNumber(process.env['TRANSLATIONS_RETRIES']) ??
      DEFAULT_ATTEMPTS,
  )

  return { timeoutSeconds, attempts: Math.max(1, attempts) }
}

/**
 * fetch() with a timeout, retried on network errors and timeouts only.
 * HTTP error responses are returned as they are and never retried.
 */
async function request(url: string, init: RequestInit, options: RequestOptions): Promise<Response> {
  const { timeoutSeconds, attempts } = resolveRequestOptions(options)
  let lastError: unknown

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutSeconds * 1000) })
    } catch (error) {
      lastError =
        error instanceof Error && error.name === 'TimeoutError'
          ? new Error(`request timed out after ${timeoutSeconds}s`)
          : error

      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
      }
    }
  }

  const reason = lastError instanceof Error ? lastError.message : String(lastError)

  throw new Error(attempts > 1 ? `${reason} (after ${attempts} attempts)` : reason)
}

async function ensureOk(response: Response): Promise<Response> {
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  }

  return response
}

/**
 * Push a single locale's translations to the Translation Manager API.
 */
export async function pushLocale({
  url,
  token,
  locale,
  groups,
  overwrite = true,
  batch,
  timeoutSeconds,
  attempts,
}: PushLocaleParams): Promise<PushResult> {
  const endpoint = `${url.replace(/\/$/, '')}/api/v1/import`

  const response = await request(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(batch ? { locale, groups, overwrite, batch } : { locale, groups, overwrite }),
    },
    { timeoutSeconds, attempts },
  )

  return (await ensureOk(response)).json() as Promise<PushResult>
}

/**
 * Fetch JSON from a Translation Manager API endpoint.
 */
export async function fetchJson<T = unknown>(
  url: string,
  token: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await request(
    url,
    {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    },
    options,
  )

  return (await ensureOk(response)).json() as Promise<T>
}

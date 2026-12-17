import type { PushResult, PushSummary } from './types.js'

/**
 * Combine the per-locale responses of one push into what it added overall.
 * A key new in several locales is listed once.
 */
export function summarizePush(results: PushResult[]): PushSummary {
  const newKeys: string[] = []
  const seen = new Set<string>()
  let hiddenCount = 0
  let historyUrl: string | null = null

  for (const result of results) {
    const listed = Array.isArray(result.new_keys) ? result.new_keys : []

    for (const key of listed) {
      if (typeof key === 'string' && !seen.has(key)) {
        seen.add(key)
        newKeys.push(key)
      }
    }

    // The server caps the list; the largest overflow is the best lower bound,
    // because the same hidden keys repeat across locales.
    hiddenCount = Math.max(hiddenCount, (result.new_keys_total ?? listed.length) - listed.length)

    if (typeof result.history_url === 'string' && result.history_url !== '') {
      historyUrl = result.history_url
    }
  }

  return { newKeys, hiddenCount, historyUrl }
}

/**
 * Lines to print after a push: the new keys (at most `limit`) and the history link.
 */
export function formatPushSummary(summary: PushSummary, limit = 50): string[] {
  const lines: string[] = []

  if (summary.newKeys.length > 0) {
    const shown = summary.newKeys.slice(0, limit)
    const hidden = summary.newKeys.length - shown.length + summary.hiddenCount

    lines.push('', 'New keys:')
    lines.push(...shown.map((key) => `  + ${key}`))

    if (hidden > 0) {
      lines.push(`  … and ${hidden} more`)
    }
  }

  if (summary.historyUrl) {
    lines.push('', `See everything this push changed: ${summary.historyUrl}`)
  }

  return lines
}

# Changelog

All notable changes to this package are documented here.

## 1.4.0

Nothing changes without the new option.

### Added

- **Several applications in one project.** `--prefix app-` (or `TRANSLATIONS_PREFIX`) for both
  commands: push names the groups `app-auth`, `app-menu`; pull takes only the groups with that
  prefix and writes `auth.json`, `menu.json`. A locale without such groups is reported as failed
  and its files are left alone.
- `addGroupPrefix()` and `takeGroupPrefix()` are exported.

## 1.3.0

Projects without lists and without sentences for keys get the same files as from 1.2.1.

### Fixed

- **Lists were pushed as one string joined with commas** (`[object Object]` for a list of
  objects). They are now pushed as a key per item (`steps.0`, `steps.1`), and pulled back as
  a list where a local file of any locale has one. The old `steps` key may stay on the
  server: pull prefers the items, and it can be deleted there.
- **Pull split sentence keys at their dots** (`"Saved. Go on."` in Laravel's JSON files).
  Such keys are now kept whole.

### Added

- `translations-pull --skip-locale uk` leaves the files of the source language alone.
- A warning names a locale file that does not parse; it used to be skipped in silence.
- `flatten()`, `shapeOf()` and the `LocaleShape` type are exported; `unflatten()` takes a
  shape as an optional second argument.

## 1.2.1

### Fixed

- **A slow or dropped connection could hang a push or pull.** Requests had no timeout of
  their own and were never retried. Every request now has a timeout (300 s by default) and
  is retried once on a connection error or timeout. HTTP error responses are not retried.

### Added

- `--timeout <seconds>` and `--retries <attempts>` for both commands, and the matching
  `TRANSLATIONS_TIMEOUT` / `TRANSLATIONS_RETRIES` environment variables.
- `pushLocale()` accepts `timeoutSeconds` and `attempts`; `fetchJson()` takes them as a
  third argument. `resolveRequestOptions()` and the `RequestOptions` type are exported.
- An animated diagram of the push → translate → pull flow in the README.

## 1.2.0

Works with the import history of the Translation Manager: every push is recorded with the
keys it added and the values it changed. Older servers ignore the new field and simply do
not return the extra data, so the command keeps working against them unchanged.

### Added

- **One push, one history entry.** `translations-push` sends the same `batch` id with every
  locale of a run, so the Translation Manager shows them as a single push instead of one
  entry per locale.
- **New keys are listed after the push**, followed by a link to the page showing everything
  the push changed:

  ```
  New keys:
    + site.reviews
    + site.hero_title

  See everything this push changed: https://translation.metasync.site/translations/…/imports/…
  ```

  At most 50 keys are printed; the rest are counted (`… and N more`).
- `pushLocale()` accepts an optional `batch` (UUID). `PushResult` gains the optional
  `batch`, `new_keys`, `new_keys_total` and `history_url`.
- `summarizePush()` and `formatPushSummary()` are exported for callers of the programmatic API.

## 1.1.0

Translations are edited in the Translation Manager UI — **[translation.metasync.site](https://translation.metasync.site/)**.

Both commands are built to run unattended in CI and deploy steps. This release is about
making them tell the truth when something goes wrong, instead of exiting `0` on work that
never happened.

### Fixed

- **A failed push reported success.** `translations-push` caught the error for a locale,
  printed it, and still exited `0` — so a CI step went green on translations that never
  reached the Translation Manager. Failed locales are now listed and the command exits `1`.
- **A failed pull aborted the run and crashed.** `translations-pull` had no error handling
  at all: the first unreachable locale became an unhandled rejection, so later locales were
  never attempted while earlier ones were already on disk. Each locale is now handled on its
  own, failures are collected, and the command exits `1` naming them.
- **`--locale=xx` for an unknown locale exited `0`.** Both commands reported success after
  doing nothing. They now exit `1`. Push does the same when `--path` contains no locale
  files at all, which in practice means the path is wrong.
- **A malformed response crashed mid-run.** A group that came back as `null` or a string
  threw a `TypeError` inside `Object.keys()`. The response shape is validated first and the
  locale is reported as failed.

### Changed

- Locale files are written to a temporary file and renamed into place, so an interrupted
  pull leaves the previous file intact instead of a truncated one.
- Locale codes and group names from the API are validated before becoming path segments.
  A group named `../../something` is refused instead of writing outside the locales
  directory. Exported as `assertSafeSegment()` for callers using the programmatic API.

### Added

- Test suite: `npm test`. Uses the built-in `node --test`, no new dependencies.

## 1.0.0

- Initial release: `translations-push` and `translations-pull`.

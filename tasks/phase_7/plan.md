# Phase 7 — Studies and Settings (next)

Status: the Studies list and individual study viewer are built and verified as
read-only dev samples / production not-connected slices. Settings is next.

## Done — Studies list

- Added `/studies.html` with a dev-only `?sample=library` mode and production
  not-connected handling.
- Added a study DTO/normalizer, `studies.list` API wrapper, sample fixture with
  multiple sources, a missing source, versions/dates, and source placeholders.
- Added the Studies list grid/components, header/nav, sample banner, loading,
  not-connected, error/retry, empty, and partial states.
- Study cards put the title first, then rectangular 84×52 source thumbnails, tags,
  and channel names; version/date stay in the footer.
- Added a study search bar filtering by title, tags, source titles, and channel
  names, with a no-results/clear-search state.
- Linked Studies from the Library nav; the sample link carries `?sample=library`.
- Tests cover list normalization, page states, the entry/production path, sample
  rendering, retry, and the Library nav link.

## Done — Individual study viewer

- Added `/study.html?study=<id>` with `studies.get`, a detail DTO/normalizer, and
  dev-only `?sample=library` sample data.
- The reader shows metadata (category/version/dates/source count), sanitised
  markdown content, source videos with YouTube links, missing-source labels, tags,
  a read-only footer, and back navigation to Studies.
- Added a shared Markdown renderer (`marked` + DOMPurify) that strips raw HTML and
  gives external links safe `target`/`rel` attributes.
- Added loading/not-connected/error/empty states and tests for sample, missing
  source, sanitisation, retry, routing, and entry/production behavior.
- Study cards link to the detail route with the sample query in dev.

## Then — Settings slices

Start with connection/provider/endpoint status and basic preferences, using
`phase_7/settings-contract.md`. Later slices: import/export/stats, updates/
troubleshooting/advanced, and destructive actions. Every control needs a bridge/
backend parity decision; the production bridge is still a not-connected stub.

## Verification target

`npm run verify:ui` (check/lint/format/build/UI tests), `npm test` legacy suite,
and browser checks at 360/1440 for `/studies.html?sample=library`,
`/study.html?study=study-1&sample=library`, and their production
not-connected states. Real Chrome unpacked load remains manual/unverified.

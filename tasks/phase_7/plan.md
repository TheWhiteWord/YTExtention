# Phase 7 — Studies and Settings (next)

Status: Studies list page is built and verified as a read-only dev sample /
production not-connected slice. The individual study viewer and Settings are next.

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

## Next — individual study viewer

- Add `/study.html?study=<id>` with `studies.get`, detail DTO, content/metadata/
  sources/version, back to Studies, loading/error/empty states.
- Link video-detail study pills to the study route (sample query in dev; real route
  in production when data exists).
- Decide content rendering (structured text first vs sanitised markdown) and whether
  export/version actions are display-only in this slice.
- Add tests for sample/production, missing sources, back navigation, and safe
  content rendering.

## Then — Settings slices

Start with connection/provider/endpoint status and basic preferences, using
`phase_7/settings-contract.md`. Later slices: import/export/stats, updates/
troubleshooting/advanced, and destructive actions. Every control needs a bridge/
backend parity decision; the production bridge is still a not-connected stub.

## Verification target

`npm run verify:ui` (check/lint/format/build/UI tests), `npm test` legacy suite,
and browser checks at 360/1440 for `/studies.html?sample=library` and
`/studies.html` (sample list vs not-connected production). Real Chrome unpacked
load remains manual/unverified.
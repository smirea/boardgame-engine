# CI

`.github/workflows/ci.yml` runs on pull requests, pushes to `master`, and manual dispatch:

- `lint:ci`: `oxlint`
- `typecheck`: `bun check`, strict DOM-free `tsconfig.consumer.json`, strict DOM `tsconfig.browser.json`, and `svelte-check-native` on `tsconfig.svelte.json`
- `test`: in-process millisecond logic suite (`bun test`)
- `package`: validates `npm pack --dry-run` contains only `src` (without tests), `package.json`, `README.md`, `CHANGELOG.md`, and `LICENSE`
- `changeset` (pull requests only): requires a changeset entry for package changes

`.github/workflows/release.yml` runs after CI succeeds on `master`, applying pending changesets, publishing via npm trusted publishing, and committing the bumped version and changelog back to `master`.

# Contributing

Bug reports, documentation fixes and ideas are welcome. For a larger change, open an issue first so we can agree on the shape of it.

## Set up

This repository is an npm workspace with one lockfile. Use Node 24.

```sh
npm ci
npm run build -w @koiwu/react-hooklink -w @koiwu/react-hooklink-data -w @koiwu/react-hooklink-ui
```

## Check a change

Run the checks for the package you changed, from its folder:

```sh
npm run typecheck
npm test
npm run test:browser
```

Then, from the root, `npm run test:scripts` and `npm run check:release`. Add a line to that package's `CHANGELOG.md` when users would notice the change.

## The docs site

The site is in `website/`. Its pages are built from the packages in this repository, so build those first.

```sh
npx playwright install chromium
npm run dev -w hooklink-site
npm run build -w hooklink-site
```

Hook pages get their words from `website/src/hookNotes.ts`, component pages from `website/src/components.ts` and guides from `website/src/guides.ts`.

## Pull requests

Keep one change per pull request, include a test for a bug fix, and say what you checked.

# Hooklink docs

Documentation and interactive TypeScript examples for [Hooklink core](https://github.com/wuuster/koiwu/tree/master/react-hooklink) and the companion UI and data packages. Versions come from the workspace package manifests.

Press `/`, Cmd+K or Ctrl+K to search guides, APIs and examples. Choose Live or Code to explore an example, or Edit to run TSX in a sandboxed frame. The frame has restricted storage and networking. Opening a project in StackBlitz sends the edited code to that service. Open Settings in the header and use the Zoom buttons to resize text from 80% to 150%. Select the percentage to reset it. Choose Dark or Light under Theme. Preferences are saved locally when browser storage is available.

**Live:** https://hooklink.github.io/

## Local preview

From the repository root:

```sh
npm ci
npm run build --workspace react-hooklink
npm run build --workspace react-hooklink-data
npm run build --workspace react-hooklink-ui
npm run build --workspace react-hooklink-ai
npm run build --workspace website
npm run preview --workspace website -- --host 127.0.0.1
```

For a phone on the same Wi-Fi network, use `--host 0.0.0.0` and open the Network URL printed by Vite. Keep the preview terminal running.

The production build writes one Markdown page per route, an index in `llms.txt`, and combined content in `llms-full.txt`. Run the production preview to check those downloads. Archived READMEs are in `public/versions`. The benchmark page measures the current browser on generated data. Build-time gzip measurements are separate from those timings.

Set `discussions` in `site.json` to true once GitHub Discussions is enabled for the library. The default feedback link opens GitHub Issues.

## Run it

Use Node 22.13+ with npm.

    npm ci
    npm run dev --workspace website

From `website/`, `npm run build` builds and checks the site, and `npm run preview` serves the production output. Development mode does not generate Markdown downloads; use the production preview to check them.

The official source is `wuuster/koiwu`, in `website/`. The `hooklink/hooklink.github.io` repository builds and publishes that source. There is no local deploy command. Run `npm run check-version --workspace website` before publishing. It passes only when each version in `released.json` is on npm, has its release tag, and is in `hosted/build.mjs`, so that hooklink.org answers from it. Pull requests run it too.

## Where things come from

- **Examples:** `src/demos/`. The Code tab shows the `// #region` block that is running.
- **Descriptions, signatures and types:** read from the installed package's README and type file.
- **Parameters and return values:** `src/reference.ts`.
- **Page list:** `src/catalog.ts`.
- **Group notes:** a group's intro and closing note are read from the README too. The Accessibility pages show its "use a native `<dialog>` first" advice and its WCAG caveat, so they say what the package says.

The type check validates hook and reference coverage. The production build checks that every core and component page has a matching code example.

- Core examples are collected from `src/demos/*.tsx` by their named regions.
- UI and data pages use `src/components.ts` for the API, `src/showcase/docs.tsx` for runnable examples and `src/showcase/pages.tsx` for instructions.
- Release notes and package setup live in `src/changelog.ts` and `src/guides.ts`. Core 1.2 adds nine form hooks and the `FormPathError` class. Draft persistence is outside this release.

## Regression checks

After a production build, run `npm run smoke --workspace website`. It checks navigation and focus, mobile text resizing, example exports, the table worker and Markdown downloads without contacting external services.

Run `npm run a11y --workspace website` for desktop/dark, or `npm run a11y --workspace website -- --mobile --light` for phone/light.

## Accessibility checks

The demos are meant to meet WCAG 2.2 AA, and axe-core finds only some problems, so they are also tried with a keyboard. Before a release, scan every page in the sitemap, in its demo and Code views, at a desktop and a phone width, with the WCAG 2 A, AA, 2.1 and 2.2 AA rules. The scan uses the site’s `@axe-core/playwright` dependency.

The accessibility demos each need a keyboard run as well: open and close the dialogs, Tab through them, press Escape, and check where focus goes.

## Search and sharing

Every hook has its own address (`/useDebounce/`), and `npm run build` draws each page to HTML, so search engines and link previews read the real content without running any script. The browser then takes over the page without redrawing it.

- **Titles and descriptions:** `src/seo.ts`. Every hook needs a `does` and a `description`, or the type check fails. The build fails if a title is over 70 characters, a description is outside 100–160, or two pages share either.
- **Address of the site:** `site.json`. Change it when the site moves to its own domain; the build, the sitemap, canonical links and share tags follow.
- **Share image:** `public/og.png`, drawn from `scripts/og-image.html` at 1200 × 630. Open that file in a browser at that size and save a screenshot.
- **Sitemap and robots.txt:** written into the build. Search engines only read `robots.txt` at the root of a domain, so submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- **Old links:** `/#useDebounce` still works and moves to `/useDebounce/`.
- **Credit and contact:** the About section on the home page names the developer and shows an email link. The address is put together in the browser, so it is in none of the generated pages (the build checks this). Without JavaScript the link goes to koiwu.com. The pages' search data names the developer and title, and the address is not in it.

## Ecosystem

The directory uses Hooklink UI's `RadioGroup` to choose a package and `Tooltip` to show the hostname on each link. Core's `useAnnouncer` announces package changes. The static page contains all the links. If you add a package, match its label and panel in the `.package-choices` rules in `src/experience.css` so switching also works without JavaScript.

Edit `src/ecosystem.ts` to update the featured links on the homepage, the directory and its Markdown export. Use a stable package URL and check that it opens the right scoped package. Only the directory itself belongs in the sitemap. Run `npm run smoke` after building to check the links against the static exports and try every package with the keyboard.

The images in `public/marks` identify link destinations. Use a vector or a high-resolution icon, or leave out `logo` for a text link. The npm, GitHub, MCP, Claude Code, Socket and UNPKG shapes come from [Simple Icons 16.42.0](https://github.com/simple-icons/simple-icons/tree/16.42.0) (CC0). The other marks come from [Yarn](https://github.com/yarnpkg/assets), [React Library Hub](https://reactlibraryhub.vercel.app/favicon.svg), [npmx](https://github.com/npmx-dev/npmx.dev/blob/main/public/favicon.svg), [jsDelivr](https://www.jsdelivr.com/icons/favicon.svg), [Context7](https://context7.com/) (the square symbol), [Tashan](https://tashan.sh/assets/favicon.svg), [findMCP](https://findmcp.dev/favicon.svg), [MCP Central](https://mcpcentral.io/apple-touch-icon.png), [Snyk](https://snyk.io/favicon.png), [npmgraph](https://npmgraph.js.org/), [Package Phobia](https://github.com/styfle/packagephobia/blob/main/public/apple-touch-icon.png) and [Koiwu](https://koiwu.com/favicon.svg).

## Analytics

Google Analytics 4 is loaded by `src/analytics.ts`, only on the published address, so local runs and previews are not counted. It is skipped for browsers that send Do Not Track or Global Privacy Control, and Google signals and ad personalisation are off. Clear `MEASUREMENT_ID` to switch it off. Moving between hooks is counted through "Page changes based on browser history events" under Enhanced measurement, which is on by default.

`src/visits.ts` counts page views as well, at the address in `visits` in `site.json`. Empty switches it off. The browser remembers the day it was last here and sends only that, so there is no id. Every browser is counted, also with Do Not Track or Global Privacy Control, and the privacy page says so.

## Ask the docs

The Ask button in the header opens a panel that sends a question to `hooklink.org/ask` and streams back an answer written from this site's pages. The server is in [`hosted/ask`](../hosted/README.md#docs-chatbot).

- **On or off:** `ask` in `site.json` is the endpoint's address. Empty hides the button, and the search's "Ask the docs instead".
- **Try it:** `VITE_ASK_URL=http://127.0.0.1:4311/ask npm run dev` uses another address. The server accepts only the published site, so start it with `ASK_EXTRA_ORIGIN` set to the address of your local site.
- **Test it:** `npm run ask --workspace website` builds the app with the panel on and tries it in a browser against a stand-in for the server.

An answer is a model's words, so `askText.tsx` draws only paragraphs, lists, bold, code and links to pages of this site. It reads the answer with `askMarkdown.ts`, which the server also uses to check the answer, so what is checked is what is shown.

## Template checks

The build validates the four page layouts and section links. Run `npm run templates` from this directory after building. It exercises eleven pages across five viewport, theme and text-size combinations. The browser loads local files only.

For a visual review, save a copy of the approved dist outside the repository before rebuilding. Run both commands from this directory with distinct output folders.

```sh
SITE_DIST=/path/to/approved-dist SITE_SNAPSHOTS=/tmp/hooklink-before npm run templates
SITE_SNAPSHOTS=/tmp/hooklink-after npm run templates
```

Compare matching screenshots using the same Chromium version and fonts. The first command only captures the previous design. The second also checks the new layout and demo interactions. Review animated or data-dependent examples manually.

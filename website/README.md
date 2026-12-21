# Hooklink docs

Documentation and interactive TypeScript examples for [Hooklink core](https://github.com/wuuster/koiwu/tree/master/react-hooklink) 1.2.0, UI 0.1.0 and data 0.1.0.

Press `/`, Cmd+K or Ctrl+K to search guides, APIs and examples. Choose Live or Code to explore an example, or Edit to run TSX in a sandboxed frame. The frame has restricted storage and networking. Opening a project in StackBlitz sends the edited code to that service. Use the header’s minus and plus buttons to resize text from 80% to 150%. Select the percentage to reset it. The sun and moon switch between purple and light mode. Preferences are saved locally when browser storage is available.

**Live:** https://wuuster.github.io/hooklink-demo/

## Phone preview

Run `npm run build` followed by `npm run phone`. Open the printed Wi-Fi URL on a device on the same network. This serves only the built files under the GitHub Pages path. Keep the terminal open and stop it with Ctrl+C. Set PORT to use another port.

The production build writes one Markdown page per route, an index in `llms.txt`, and combined content in `llms-full.txt`. Run the production preview to check those downloads. Archived READMEs are in `public/versions`. The benchmark page measures the current browser on generated data. Build-time gzip measurements are separate from those timings.

Set `discussions` in `site.json` to true once GitHub Discussions is enabled for the library. The default feedback link opens GitHub Issues.

## Run it

Use Node 22.13+ with npm.

    npm ci
    npm run dev

`npm run build` builds the site and checks it. `npm run preview` serves the result at the address it will have online. `npm run deploy` publishes it. `npm run standalone` makes a single file, `Hooklink.html`, that opens without a server.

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

## Accessibility checks

The demos are meant to meet WCAG 2.2 AA, and axe-core finds only some problems, so they are also tried with a keyboard (and VoiceOver). Before a release, scan every page in the sitemap, in its demo and Code views, at a desktop and a phone width, with the WCAG 2 A, AA, 2.1 and 2.2 AA rules. `@axe-core/playwright` is not a dependency of this site: the scan can use the copy installed for `react-hooklink`'s own browser tests.

The accessibility demos each need a keyboard run as well: open and close the dialogs, Tab through them, press Escape, and check where focus goes.

## Search and sharing

Every hook has its own address (`/useDebounce/`), and `npm run build` draws each page to HTML, so search engines and link previews read the real content without running any script. The browser then takes over the page without redrawing it.

- **Titles and descriptions:** `src/seo.ts`. Every hook needs a `does` and a `description`, or the type check fails. The build fails if a title is over 70 characters, a description is outside 100–160, or two pages share either.
- **Address of the site:** `site.json`. Change it when the site moves to its own domain; the build, the sitemap, canonical links and share tags follow.
- **Share image:** `public/og.png`, drawn from `scripts/og-image.html` at 1200 × 630. Open that file in a browser at that size and save a screenshot.
- **Sitemap and robots.txt:** written into the build. Search engines only read `robots.txt` at the root of a domain, so submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools.
- **Old links:** `/#useDebounce` still works and moves to `/useDebounce/`.
- **Credit and contact:** the About section on the home page names the developer and shows an email link. The address is put together in the browser, so it is in none of the generated pages (the build checks this). Without JavaScript the link goes to koiwu.com. The pages' search data names the developer and title, and the address is not in it.

## Analytics

Google Analytics 4 is loaded by `src/analytics.ts`, only on the published address, so local runs and previews are not counted. It is skipped for browsers that send Do Not Track or Global Privacy Control, and Google signals and ad personalisation are off. Clear `MEASUREMENT_ID` to switch it off. Moving between hooks is counted through "Page changes based on browser history events" under Enhanced measurement, which is on by default.

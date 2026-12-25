# Preserve the approved Hooklink website

- Keep the homepage hero, carousel, package colors and navigation intact. Change release content in the existing data and slides.
- Use the four layouts. Home owns the landing page. ReferencePage owns API pages. GuidePage renders an overview when a showcase is registered and a reading guide otherwise.
- For a reference, supply a demo, short description, practical "when" sentence, notes, related APIs and signature or props. Put these in the existing typed catalogs. Never duplicate the reference shell, pager or demo controls.
- Keep the short introduction focused on what the API does. Put interaction instructions inside the demo and caveats in guidance. Reuse DemoToolbar, Code and Snippet.
- Use guide blocks. Keep specialized sections such as benchmarks and release history consistent across HTML and Markdown. Use shared data for both outputs.
- Reuse tokens.css and the existing theme variables. Avoid per-route CSS, arbitrary colors, spacing, type sizes and inline layout in templates. Interactive examples can have their own internal layouts.
- From website, run npm run build, npm run templates and npm run smoke with the workspace packages built and Chromium installed. For visual changes, compare the same routes in both builds as described in README.md. Inspect intentional differences before accepting a new baseline.

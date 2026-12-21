// Draws one share picture (1200 x 630) for each page, into dist/og/. Run by `npm run build`; it needs
// Playwright's Chromium (`npx playwright install chromium`).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { cards } = await import(pathToFileURL(resolve('dist-server/entry-server.js')).href);
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const card = ({ heading, line }) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;color:#f7f6ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:radial-gradient(ellipse 70% 85% at 22% 0,#8052ef5c,transparent 65%),radial-gradient(ellipse 50% 60% at 100% 100%,#5ce6bb26,#090a10 70%)}
header{font-size:34px;font-weight:700}
h1{font-size:${heading.length > 34 ? 60 : 76}px;line-height:1.08;letter-spacing:-.03em;overflow-wrap:anywhere}
p{margin-top:28px;font-size:30px;line-height:1.4;color:#c6c3d8}
footer{font:500 24px ui-monospace,Menlo,monospace;color:#b49aff}
</style><header>Hooklink</header><main><h1>${escape(heading)}</h1><p>${escape(line)}</p></main><footer>@koiwu/react-hooklink</footer>`;

mkdirSync('dist/og', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const all = cards();
for (const item of all) {
  await page.setContent(card(item));
  await page.screenshot({ path: `dist/og/${item.route}.png` });
}
await browser.close();
console.log(`Drew ${all.length} share pictures.`);

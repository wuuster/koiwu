import type { Page, TestInfo } from '@playwright/test';

// Safari, and so WebKit on a Mac, skips buttons and links when Tab is pressed, unless
// the user turns on "Press Tab to highlight each item". Option+Tab visits them, which
// is what Tab does everywhere else (and in WebKit on Linux and Windows).
const fullKeyboard = (info: TestInfo) => info.project.name === 'webkit' && process.platform === 'darwin';

/** Press Tab, or Shift+Tab, so that it reaches buttons in every browser. */
export function tabber(page: Page, info: TestInfo) {
  const prefix = fullKeyboard(info) ? 'Alt+' : '';
  return {
    tab: (times = 1) => repeat(page, `${prefix}Tab`, times),
    back: (times = 1) => repeat(page, `${prefix}Shift+Tab`, times),
  };
}

async function repeat(page: Page, key: string, times: number) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

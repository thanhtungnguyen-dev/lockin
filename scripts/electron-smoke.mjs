import path from 'node:path';
import { _electron as electron } from 'playwright-core';

const ARTIFACT_DIR =
  'C:\\Users\\ntung\\.gemini\\antigravity\\brain\\f7771036-dc91-4109-9ed0-8615c5290316';

const electronApp = await electron.launch({
  args: ['.'],
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: '',
  },
});

try {
  const win = await electronApp.firstWindow();
  await win.waitForLoadState('domcontentloaded');
  await win.waitForTimeout(1800);

  const titleVisible = await win.locator('h1', { hasText: 'Ôn Tập' }).isVisible();
  if (!titleVisible) {
    throw new Error('Expected "Ôn Tập" heading in Electron window');
  }

  const isDesktop = await win.evaluate(() => Boolean(window.desktop?.isDesktop));
  if (!isDesktop) {
    throw new Error('Expected window.desktop.isDesktop === true');
  }

  const outPath = path.join(ARTIFACT_DIR, 'v2_electron.png');
  await win.screenshot({ path: outPath });
  console.log('PASS Electron smoke test:', { titleVisible, isDesktop, outPath });
} finally {
  await electronApp.close();
}

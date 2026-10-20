const { chromium } = require('@playwright/test');
const { getDevServerUrl } = require('./e2e-env.cjs');

(async () => { // NOSONAR javascript:S6544 - CJS script; keep IIFE
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE', msg.type(), msg.text()));

  try {
    console.log('navigating to edit page');
    const devServerUrl = getDevServerUrl();
    await page.goto(`${devServerUrl}/edit-post/post-b`, { timeout: 120000, waitUntil: 'load' });
    console.log('after-load: page content length', (await page.content()).length);

    const titleLocator = page.locator('input[placeholder="Enter post title"]');
    const foundTitle = await titleLocator.waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    console.log('title input found:', foundTitle);

    const formCount = await page.locator('form').count();
    console.log('form count:', formCount);

    const cmCount = await page.locator('.CodeMirror').count();
    console.log('CodeMirror count:', cmCount);

    const taCount = await page.locator('textarea#simplemde-editor-1').count();
    console.log('textarea#simplemde-editor-1 count:', taCount);

    const taVisible = taCount ? await page.locator('textarea#simplemde-editor-1').isVisible() : false;
    console.log('textarea visible:', taVisible);

    const body = await page.content();
    console.log('body snippet (first 1000 chars):\n', body.slice(0, 1000));
  } catch (err) {
    console.error('ERR', err);
  } finally {
    await browser.close();
    process.exit(0);
  }
})();

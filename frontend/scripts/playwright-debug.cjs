const { chromium } = require('playwright');
const { getDevServerUrl } = require('./e2e-env.cjs');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(getDevServerUrl());
  const signInButtons = await page.locator('button:has-text("Sign in")').allTextContents();
  console.log('sign in button count', signInButtons.length, signInButtons);
  try {
    await page.locator('button:has-text("Sign in")').first().click();
    console.log('clicked sign in button');
  } catch (e) {
    console.error('click failed', e.message);
  }
  await page.waitForTimeout(1000);
  const modalCount = await page.locator('[data-testid="auth-modal"]').count();
  console.log('auth-modal count', modalCount);
  for (let i = 0; i < modalCount; ++i) {
    const locator = page.locator('[data-testid="auth-modal"]').nth(i);
    const visible = await locator.isVisible();
    const box = await locator.boundingBox();
    console.log('modal', i, 'visible', visible, 'box', box);
  }
  const signupCount = await page.locator('[data-testid="auth-tab-signup"]').count();
  console.log('auth-tab-signup count', signupCount);
  for (let i = 0; i < signupCount; ++i) {
    const locator = page.locator('[data-testid="auth-tab-signup"]').nth(i);
    const visible = await locator.isVisible();
    const box = await locator.boundingBox();
    console.log('signup', i, 'visible', visible, 'box', box);
  }
  await browser.close();
})();

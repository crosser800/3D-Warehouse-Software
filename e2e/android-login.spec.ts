import { expect, test } from '@playwright/test';

test('APK artwork fills the screen while sign-in stays clear of system bars', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {value:'Android'});
    Object.assign(window, {__TAURI_INTERNALS__: {}});
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.pathname === '/functions/v1/username-login') {
      return route.fulfill({status:401, json:{error:'Test login rejected'}});
    }
    return route.abort();
  });
  const cdp = await page.context().newCDPSession(page);
  await page.goto('/');
  for (const [width,height,left,right,bottom] of [[390,800,0,0,48],[844,390,36,48,0]]) {
    await page.setViewportSize({width,height});
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:32,left,right,bottom}});
    await expect(page.locator('#root')).toHaveCSS('top','32px');
    const art = page.locator('main > [aria-hidden="true"]').first();
    await expect(art).toBeVisible();
    expect(await art.boundingBox()).toEqual({x:0,y:0,width,height});
    const submit = page.getByRole('button',{name:'Sign in',exact:true});
    await submit.scrollIntoViewIfNeeded();
    const box = (await submit.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(32);
    expect(box.y+box.height).toBeLessThanOrEqual(height-bottom);
    expect(box.x).toBeGreaterThanOrEqual(left);
    expect(box.x+box.width).toBeLessThanOrEqual(width-right);
    await page.screenshot({path:test.info().outputPath('login-'+width+'.png'),scale:'css'});
  }
  await page.getByPlaceholder('Your username').fill('test-user');
  await page.locator('input[type=password]').fill('test-only');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByText('Test login rejected')).toBeVisible();
  await expect(page.getByPlaceholder('Your username')).toHaveValue('test-user');
});

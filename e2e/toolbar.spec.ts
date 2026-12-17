import { expect, test } from '@playwright/test';
import { openSection } from './openSection';

test.beforeEach(async ({ page }) => {
  const id = '10000000-0000-4000-8000-000000000001';
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub:id, exp:expires })).toString('base64url')}.test`;
  await page.addInitScript(({ id, expires, token }) => {
    localStorage.setItem('wms-auth-session', JSON.stringify({ access_token: token, refresh_token: 'test', expires_at: expires, expires_in: 3600, token_type:'bearer', user:{ id, email:'test@example.invalid' } }));
  }, { id, expires, token });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    let data: unknown = [];
    if (url.pathname.endsWith('/rpc/load_warehouse_layout')) data = {revision:'test',racks:[],objects:[]};
    if (url.pathname.includes('/auth/v1/user')) data = { id, email:'test@example.invalid' };
    if (url.pathname.includes('/profiles')) {
      const profile = { id, username:'tester', display_name:'Test user', role:'super_admin', warehouse_names:[] };
      data = route.request().headers().accept?.includes('object') ? profile : [profile];
    }
    if (url.pathname.endsWith('/products')) data = [{id:1,product_name:'Test product',category_id:1,availability:'Available',status:'Active'}];
    if (url.pathname.endsWith('/product_variations')) data = [{id:1,product_id:1,sku_code:'SKU',variation_group_id:1,availability:'Available',variation_name:'Test'}];
    if (url.pathname.endsWith('/warehouses')) data = [{id:'w1',name:'Warehouse A'},{id:'w2',name:'Warehouse B'}];
    if (url.pathname.endsWith('/warehouse_item_quantities')) data = [{warehouse_id:'w1',quantity:10},{warehouse_id:'w2',quantity:20}];
    await route.fulfill({ json:data, headers:{'content-range':'0-0/1'} });
  });
});

test('pending and failed layouts prevent editing, retry loads the current warehouse', async ({page}) => {
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  let failed = false;
  await page.route('**/rpc/load_warehouse_layout', async route => {
    if (route.request().postDataJSON().target === 'w1') await delayed;
    else if (!failed) {
      failed = true;
      return route.fulfill({status:503,json:{message:'Temporarily unavailable'}});
    }
    await route.fulfill({json:{revision:'ready',racks:[],objects:[]}});
  });
  await openSection(page,'Racks');
  await expect(page.getByRole('button',{name:'Loading…'})).toBeDisabled();
  await expect(page.getByRole('button',{name:/Add object/})).toBeDisabled();
  await page.getByLabel('Warehouse layout').selectOption('w2');
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await page.getByRole('button',{name:'Edit layout'}).click();
  await page.getByRole('button',{name:/Add object/}).click();
  await page.getByRole('menuitem',{name:'Wall'}).click();
  const late = page.waitForResponse(r=>r.url().endsWith('/rpc/load_warehouse_layout'));
  release();
  await late;
  await expect(page.getByRole('button',{name:'Save layout'})).toBeEnabled();
  await page.getByRole('button',{name:'Open account menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('alertdialog')).toContainText('Unsaved rack changes');
});

test('viewer can browse but cannot start editing', async ({page}) => {
  await page.route('**/profiles?*', route => route.fulfill({json:{role:'viewer'}}));
  await page.route('**/user_permissions?*', route => route.fulfill({json:[{permission_name:'Racks'}]}));
  await openSection(page,'Racks');
  await expect(page.getByRole('button',{name:'View only'})).toBeDisabled();
  await expect(page.getByRole('button',{name:/Add object/})).toBeDisabled();
  await page.keyboard.press('Control+v');
  await expect(page.getByRole('button',{name:'Save layout'})).toHaveCount(0);
});

test('sign out prompts for unsaved edits and cancel keeps the layout', async ({page}) => {
  await page.setViewportSize({width:1024,height:1366});
  await openSection(page,'Racks');
  await page.getByRole('button',{name:'Edit layout'}).click();
  await page.getByRole('button',{name:/Add object/}).click();
  await page.getByRole('menuitem',{name:'Wall'}).click();
  await page.getByRole('button',{name:'Open account menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByRole('button',{name:'Stay here'}).click();
  await expect(page.getByRole('button',{name:'Save layout'})).toBeEnabled();
  await page.getByRole('button',{name:'Open account menu'}).click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await page.getByRole('button',{name:'Discard and continue'}).click();
  await expect(page.locator('.app-shell')).toHaveCount(0);
});

test('idle map stops drawing and resumes after resize', async ({page}) => {
  await page.addInitScript(() => {
    const clear = WebGL2RenderingContext.prototype.clear;
    WebGL2RenderingContext.prototype.clear = function(mask) {
      const canvas = this.canvas as HTMLCanvasElement;
      canvas.dataset.draws = String(Number(canvas.dataset.draws || 0) + 1);
      clear.call(this, mask);
    };
  });
  await page.setViewportSize({width:768,height:1024});
  await openSection(page,'Racks');
  const canvas = page.locator('canvas[data-draws]').first();
  await expect(page.getByText('Idle',{exact:true})).toBeVisible();
  const before = await canvas.getAttribute('data-draws');
  await page.waitForTimeout(2000);
  expect(await canvas.getAttribute('data-draws')).toBe(before);
  await page.setViewportSize({width:820,height:1100});
  await expect(canvas).not.toHaveAttribute('data-draws',before!);
});

test.describe('tablet drawer', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });
  test('close button dismisses navigation', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open navigation' }).tap();
    const close = page.locator('.sidebar .mobile-close-button');
    await expect(close).toHaveCSS('border-radius', '50%');
    await expect(close).toHaveCSS('height', '44px');
    await expect(close).toHaveCSS('width', '44px');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.sidebar :focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    const trigger = page.getByRole('button',{name:'Open navigation'});
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await close.tap();
    await expect(page.locator('.mobile-navigation-open')).toHaveCount(0);
  });
});

test('toolbar keeps tablets compact and phone buttons usable; opacity dismisses', async ({page}) => {
  test.setTimeout(90000);
  for (const [width,height] of [[768,1024],[1024,1366],[320,740],[412,915],[600,960],[568,320],[900,540],[1440,850]]) {
    await page.setViewportSize({width,height});
    await openSection(page,'Racks');
    await page.getByRole('button',{name:'Edit layout',exact:true}).click();
    const toolbar = page.getByLabel('Rack overview tools',{exact:true});
    const layout = await toolbar.evaluate(el => {
      const boxes = [...el.querySelectorAll(':scope > button')].map(e=>e.getBoundingClientRect());
      const transform=el.querySelector('fieldset')!.getBoundingClientRect();
      const bounds=el.getBoundingClientRect();
      return {buttons:boxes.map(b=>({x:b.x,y:b.y,width:b.width,height:b.height})),transformY:transform.y, transformBottom:transform.bottom, top:bounds.top,bottom:bounds.bottom, overflow:el.scrollWidth>el.clientWidth+1};
    });
    expect(layout.overflow).toBe(false);
    if (width >= 600 || width > height) expect(Math.max(...layout.buttons.map(b=>b.y))-Math.min(...layout.buttons.map(b=>b.y))).toBeLessThan(2);
    if (height > width) expect(Math.min(...layout.buttons.map(b=>b.width))).toBeGreaterThanOrEqual(36);
    for(const box of layout.buttons) expect(Math.abs(box.width-box.height)).toBeLessThan(1);
    if(height>width && width<=600) expect(layout.transformY).toBeGreaterThan(layout.buttons[0].y+layout.buttons[0].height);
    else if (height>width) {
      expect(layout.transformY).toBeLessThan(layout.buttons[0].y+layout.buttons[0].height);
      expect(layout.buttons[1].x-layout.buttons[0].x-layout.buttons[0].width).toBeLessThanOrEqual(4);
    }
    else expect(layout.transformBottom).toBeLessThanOrEqual(layout.bottom);
    const button=page.getByRole('button',{name:'Adjust rack opacity',exact:true});
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const slider=page.getByRole('slider',{name:'Selected rack opacity',exact:true});
    await expect(slider).toBeVisible();
    await slider.fill('0.55');
    await expect(page.locator('[popover] label')).toContainText('55%');
    await page.getByPlaceholder('Search item code').click();
    await expect(slider).toBeHidden();
    await button.click();
    await expect(slider).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(slider).toBeHidden();
    await page.screenshot({path:test.info().outputPath(`toolbar-${width}.png`)});
  }
});

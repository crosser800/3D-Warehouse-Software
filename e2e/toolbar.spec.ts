import { expect, test } from '@playwright/test';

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

async function openSection(page: import('@playwright/test').Page, name: string) {
  await page.goto('/');
  if (page.viewportSize()!.width < 700) await page.getByRole('button',{name:'More',exact:true}).click();
  if (page.viewportSize()!.width >= 700 && page.viewportSize()!.width <= 900) await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  await page.locator('.sidebar').getByRole('button',{name,exact:true}).click();
}



test('toolbar fits landscape and uses two rows in portrait; opacity dismisses', async ({page}) => {
  test.setTimeout(90000);
  for (const [width,height] of [[320,740],[412,915],[768,1024],[568,320],[900,540],[1440,850]]) {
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
    expect(Math.max(...layout.buttons.map(b=>b.y))-Math.min(...layout.buttons.map(b=>b.y))).toBeLessThan(2);
    for(const box of layout.buttons) expect(Math.abs(box.width-box.height)).toBeLessThan(1);
    if(height>width) expect(layout.transformY).toBeGreaterThan(layout.buttons[0].y+layout.buttons[0].height);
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
    await page.screenshot({path:`graphify-out/toolbar-${width}.png`});
  }
});
